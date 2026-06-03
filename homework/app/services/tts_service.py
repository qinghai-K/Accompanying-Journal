import re
from loguru import logger
from app.config import settings
from app.models.schemas import TtsResult, TtsSegment

_MS_PER_CHAR = 60
_PUNCT_ONLY = re.compile(r"^[\s\W]+$")

# 运行时缓存 role_id -> voice profile（避免每次合成都读文件/请求）
_voice_profile_cache: dict[str, dict] = {}


def _should_skip(text: str) -> bool:
    if not text or not text.strip():
        return True
    if _PUNCT_ONLY.match(text.strip()):
        return True
    valid = re.findall(r"[\u4e00-\u9fff\w]", text)
    return len(valid) < 2


async def _get_voice_profile(figure_id: str) -> dict | None:
    """获取指定角色的 voice profile（懒加载，缓存到进程生命周期）。"""
    if figure_id in _voice_profile_cache:
        return _voice_profile_cache.get(figure_id) or None

    try:
        from app.services.role_data_service import get_voice_id as _get_voice_id_from_role
        voice_id = await _get_voice_id_from_role(figure_id)
        if voice_id:
            _voice_profile_cache[figure_id] = {"voice_id": voice_id}
            return _voice_profile_cache[figure_id]
    except Exception:
        pass

    from app.integrations.voice_enrollment import get_or_enroll
    from app.services.role_data_service import get_role_data as _get_role_data, update_voice_profile

    try:
        role_data = await _get_role_data(figure_id)
        character = role_data.get("character") or figure_id
        audio_dir = role_data.get("voice_reference_audio_dir") or settings.VOICE_REFERENCE_AUDIO_DIR
        force_rebuild = bool(role_data.get("force_rebuild") or False)

        profile = await get_or_enroll(character=character, audio_dir=audio_dir, force_rebuild=force_rebuild)
        await update_voice_profile(figure_id, profile)
        _voice_profile_cache[figure_id] = profile
        return profile
    except Exception as e:
        logger.error(f"[TtsService] voice enrollment failed for {figure_id}: {e}")
        _voice_profile_cache[figure_id] = {}
        return None


async def _synthesize_api(figure_id: str, text: str) -> dict:
    """根据 TTS_PROVIDER 路由到对应实现。"""
    provider = settings.TTS_PROVIDER

    if provider == "qwen_vc_realtime":
        profile = await _get_voice_profile(figure_id)
        voice_id = (profile or {}).get("voice_id")
        if not voice_id:
            raise RuntimeError("qwen_vc_realtime: no voice_id available, enrollment may have failed")
        from app.integrations.qwen_tts_vc import synthesize as vc_synthesize
        return await vc_synthesize(text, voice_id)

    from app.integrations.qwen_tts import synthesize as tts_synthesize
    return await tts_synthesize(text)


async def synthesize(figure_id: str, text: str) -> TtsResult:
    segment = await synthesize_segment(figure_id, 0, text)
    return TtsResult(figure_id=figure_id, text=text, audio_url=segment.audio_url)


async def synthesize_segment(figure_id: str, segment_index: int, text: str) -> TtsSegment:
    if _should_skip(text):
        logger.debug(f"[TtsService] segment[{segment_index}] skipped (filtered): {text!r}")
        return _mock_segment(figure_id, segment_index, text, duration_ms=0)

    if not settings.QWEN_API_KEY:
        logger.warning(f"[TtsService] QWEN_API_KEY not set, mock fallback for segment[{segment_index}]")
        return _mock_segment(figure_id, segment_index, text)

    try:
        result = await _synthesize_api(figure_id, text)
        seg = TtsSegment(
            figure_id=figure_id,
            segment_index=segment_index,
            text=text,
            audio_url=result["audio_path"],
            duration_ms=result["duration_ms"],
            mouth_open_level=_estimate_mouth_open(text),
        )
        logger.debug(
            f"[TtsService] segment[{segment_index}] OK | "
            f"path={result['audio_path']} duration={result['duration_ms']}ms"
        )
        return seg
    except Exception as e:
        logger.error(f"[TtsService] segment[{segment_index}] FAILED (mock fallback): {e}")
        return _mock_segment(figure_id, segment_index, text)


def _mock_segment(figure_id: str, segment_index: int, text: str, duration_ms: int | None = None) -> TtsSegment:
    if duration_ms is None:
        duration_ms = len(text) * _MS_PER_CHAR
    return TtsSegment(
        figure_id=figure_id,
        segment_index=segment_index,
        text=text,
        audio_url=None,
        duration_ms=duration_ms,
        mouth_open_level=0.6,
    )


def _estimate_mouth_open(text: str) -> float:
    open_vowels = set("啊哦哈呀嗯哇aeiouAEIOU")
    ratio = sum(1 for c in text if c in open_vowels) / max(len(text), 1)
    return round(min(0.4 + ratio * 2, 1.0), 2)
