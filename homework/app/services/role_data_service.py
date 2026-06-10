import asyncio
import base64
import json
from datetime import datetime
from pathlib import Path
from typing import Any

from loguru import logger

from app.config import settings
from app.db.database import SessionLocal
from app.db import crud


# 进程内缓存（按 figure_id 缓存“当前值 + version”）
_role_cache: dict[str, dict[str, Any]] = {}


def _default_role_data(figure_id: str) -> dict[str, Any]:
    # 默认角色数据：基于当前 settings.FIGURE_*，并把 character 映射为 figure_id
    return {
        "character": figure_id,
        "name": settings.FIGURE_NAME,
        "persona": settings.FIGURE_PERSONA,
        "style": settings.FIGURE_STYLE,
        "voice_reference_audio_dir": settings.VOICE_REFERENCE_AUDIO_DIR,
        "voice_profile_store_dir": settings.VOICE_PROFILE_STORE_DIR,
        # 可由前端写入/或 TTS VC 首次合成时写入：voice_id / target_model 等
        "voice_id": "",
        "voice_target_model": settings.QWEN_TTS_VC_MODEL,
    }


def _merge_with_defaults(figure_id: str, data: dict[str, Any]) -> dict[str, Any]:
    d = data or {}
    defaults = _default_role_data(figure_id)
    merged = {**defaults, **d}
    merged["character"] = merged.get("character") or figure_id
    # 确保 JSON 可序列化
    merged = json.loads(json.dumps(merged, ensure_ascii=False))
    return merged


async def get_role_data(figure_id: str) -> dict[str, Any]:
    """读取当前角色数据；如不存在则初始化为默认值（并写入历史）。"""
    cached = _role_cache.get(figure_id)
    if cached:
        return cached["data"]

    def _run():
        with SessionLocal() as db:
            current = crud.get_role_current(db, figure_id)
            if current is not None:
                data, version = current
                return data, version
            # 不存在：写入默认数据
            default_data = _default_role_data(figure_id)
            data, version = crud.set_role_data(db, figure_id, default_data, reason="init_default")
            return data, version

    data, version = await asyncio.to_thread(_run)
    _role_cache[figure_id] = {"data": data, "version": version, "updated_at": datetime.utcnow().isoformat()}
    return data


async def get_role_version(figure_id: str) -> int:
    def _run():
        with SessionLocal() as db:
            current = crud.get_role_current(db, figure_id)
            if current is None:
                # 保底：创建默认
                default_data = _default_role_data(figure_id)
                _, version = crud.set_role_data(db, figure_id, default_data, reason="init_default")
                return int(version)
            _, version = current
            return int(version)

    version = await asyncio.to_thread(_run)
    return version


async def get_role_history(figure_id: str, limit: int | None = None) -> list[dict[str, Any]]:
    def _run():
        with SessionLocal() as db:
            rows = crud.get_role_history(db, figure_id, limit=limit)
            return [
                {
                    "version": int(r.version),
                    "op_type": r.op_type,
                    "reason": r.reason,
                    "created_at": r.created_at.isoformat() if r.created_at else "",
                    "data": json.loads(r.data_json or "{}") if r.data_json else {},
                }
                for r in rows
            ]

    return await asyncio.to_thread(_run)


async def set_role_data(figure_id: str, data: dict[str, Any], reason: str = "") -> dict[str, Any]:
    merged = _merge_with_defaults(figure_id, data)

    def _run():
        with SessionLocal() as db:
            current, version = crud.set_role_data(db, figure_id, merged, reason=reason)
            return current, version

    current, version = await asyncio.to_thread(_run)
    _role_cache[figure_id] = {"data": current, "version": version, "updated_at": datetime.utcnow().isoformat()}
    return {"data": current, "version": version}


async def clear_role_data(figure_id: str, mode: str = "soft", reason: str = "") -> dict[str, Any]:
    merged = _default_role_data(figure_id)

    def _run():
        with SessionLocal() as db:
            current, version = crud.clear_role_data(db, figure_id, merged, mode=mode, reason=reason)
            return current, version

    current, version = await asyncio.to_thread(_run)
    _role_cache[figure_id] = {"data": current, "version": version, "updated_at": datetime.utcnow().isoformat()}
    return {"data": current, "version": version}


async def get_role_text_fields(figure_id: str) -> dict[str, str]:
    """
    为对话系统 prompt 提供字段：
      - name
      - persona
      - style
    """
    data = await get_role_data(figure_id)
    return {
        "name": str(data.get("name") or settings.FIGURE_NAME),
        "persona": str(data.get("persona") or settings.FIGURE_PERSONA),
        "style": str(data.get("style") or settings.FIGURE_STYLE),
    }


async def get_voice_id(figure_id: str) -> str | None:
    data = await get_role_data(figure_id)
    vid = data.get("voice_id") or ""
    return str(vid) if vid else None


async def update_voice_profile(figure_id: str, voice_profile: dict[str, Any]) -> None:
    # 把 enrollment 返回的 voice_id 写回角色数据，供后续直接合成使用
    payload = {
        "voice_id": voice_profile.get("voice_id", "") or "",
        "voice_target_model": voice_profile.get("target_model", "") or "",
        "voice_reference_audio_dir": voice_profile.get("source_audio_dir", "") or "",
        "character": voice_profile.get("character", figure_id) or figure_id,
    }
    await set_role_data(figure_id, payload, reason="update_voice_profile")


async def pack_role_data(
    figure_id: str,
    include_history: bool = True,
    include_voice_profile_file: bool = True,
    history_limit: int | None = None,
) -> dict[str, Any]:
    """
    打包角色数据（后续可让前端下载/导入）。
    返回一个可序列化 dict，其中 voice_profile_file 可包含 base64 内容。
    """
    data = await get_role_data(figure_id)
    version = await get_role_version(figure_id)

    package: dict[str, Any] = {
        "role_id": figure_id,
        "exported_at": datetime.utcnow().isoformat(),
        "current_version": version,
        "current": data,
        "include_history": include_history,
    }

    if include_history:
        package["history"] = await get_role_history(figure_id, limit=history_limit)

    if include_voice_profile_file:
        character = data.get("character") or figure_id
        profile_path = Path(settings.VOICE_PROFILE_STORE_DIR) / str(character) / "voice_profile.json"
        if profile_path.exists():
            raw = profile_path.read_bytes()
            package["voice_profile_file"] = {
                "path": str(profile_path),
                "file_name": profile_path.name,
                "base64": base64.b64encode(raw).decode("ascii"),
            }
        else:
            package["voice_profile_file"] = None

    return package


class RoleDataMQTTService:
    """
    MQTT 角色数据服务（前端通过 MQTT 调用：读/写/打包/清空）。
    """

    def __init__(self, mqtt):
        from app.mqtt import topics

        self._mqtt = mqtt
        self._topics = topics

        mqtt.subscribe(topics.ROLE_DATA_GET, self.handle_get)
        mqtt.subscribe(topics.ROLE_DATA_SET, self.handle_set)
        mqtt.subscribe(topics.ROLE_DATA_PACK, self.handle_pack)
        mqtt.subscribe(topics.ROLE_DATA_CLEAR, self.handle_clear)

    async def _reply(self, request_id: str, ok: bool, payload: dict[str, Any]):
        payload_out = {"request_id": request_id, "ok": ok, **payload}
        await self._mqtt.publish(self._topics.ROLE_DATA_RESPONSE, payload_out)

    @staticmethod
    def _extract_role_id(data: dict[str, Any]) -> str:
        # 兼容字段命名：role_id / figure_id
        rid = data.get("role_id") or data.get("figure_id") or ""
        return str(rid) if rid else settings.FIGURE_ID

    async def handle_get(self, topic: str, data: dict):
        request_id = str(data.get("request_id") or "")
        if not request_id:
            request_id = f"req_{datetime.utcnow().timestamp()}"

        try:
            role_id = self._extract_role_id(data)
            include_history = bool(data.get("include_history", False))
            history_limit = data.get("history_limit")
            if isinstance(history_limit, (int, float)):
                history_limit = int(history_limit)
            else:
                history_limit = None

            role_data = await get_role_data(role_id)
            version = await get_role_version(role_id)

            out: dict[str, Any] = {
                "operation": "get",
                "role_id": role_id,
                "data": role_data,
                "version": version,
            }
            if include_history:
                out["history"] = await get_role_history(role_id, limit=history_limit)
            await self._reply(request_id, True, out)
        except Exception as e:
            logger.exception("handle_get failed")
            await self._reply(request_id, False, {"operation": "get", "error": str(e)})

    async def handle_set(self, topic: str, data: dict):
        request_id = str(data.get("request_id") or "")
        if not request_id:
            request_id = f"req_{datetime.utcnow().timestamp()}"

        try:
            role_id = self._extract_role_id(data)
            role_payload = data.get("data") or data.get("role_data") or {}
            if not isinstance(role_payload, dict):
                raise ValueError("payload.data must be an object")
            reason = str(data.get("reason") or "")

            result = await set_role_data(role_id, role_payload, reason=reason)
            await self._reply(
                request_id,
                True,
                {"operation": "set", "role_id": role_id, "data": result["data"], "version": result["version"]},
            )
        except Exception as e:
            logger.exception("handle_set failed")
            await self._reply(request_id, False, {"operation": "set", "error": str(e)})

    async def handle_pack(self, topic: str, data: dict):
        request_id = str(data.get("request_id") or "")
        if not request_id:
            request_id = f"req_{datetime.utcnow().timestamp()}"

        try:
            role_id = self._extract_role_id(data)
            include_history = bool(data.get("include_history", True))
            include_voice_profile_file = bool(data.get("include_voice_profile_file", True))
            history_limit = data.get("history_limit")
            if isinstance(history_limit, (int, float)):
                history_limit = int(history_limit)
            else:
                history_limit = None

            package = await pack_role_data(
                role_id,
                include_history=include_history,
                include_voice_profile_file=include_voice_profile_file,
                history_limit=history_limit,
            )
            await self._reply(
                request_id,
                True,
                {"operation": "pack", "role_id": role_id, "package": package},
            )
        except Exception as e:
            logger.exception("handle_pack failed")
            await self._reply(request_id, False, {"operation": "pack", "error": str(e)})

    async def handle_clear(self, topic: str, data: dict):
        request_id = str(data.get("request_id") or "")
        if not request_id:
            request_id = f"req_{datetime.utcnow().timestamp()}"

        try:
            role_id = self._extract_role_id(data)
            mode = str(data.get("mode") or "soft")  # soft | hard
            reason = str(data.get("reason") or "")

            result = await clear_role_data(role_id, mode=mode, reason=reason)
            await self._reply(
                request_id,
                True,
                {"operation": "clear", "role_id": role_id, "data": result["data"], "version": result["version"]},
            )
        except Exception as e:
            logger.exception("handle_clear failed")
            await self._reply(request_id, False, {"operation": "clear", "error": str(e)})

