"""
情绪广播：在 emotion/user 发布之后，按用户偏好与 room_id 条件发布房间级 MQTT。
偏好存 SQLite；广播 topic 仅包含已消毒的 room_id，避免误发全站。
"""
import asyncio
import re
import time
from loguru import logger

from app.db.database import SessionLocal
from app.db import crud
from app.mqtt import topics
from app.models.schemas import EmotionBroadcast, EmotionResult

_ROOM_SAFE = re.compile(r"[^a-zA-Z0-9_-]+")


def sanitize_room_id(raw: str | None) -> str | None:
    if not raw or not str(raw).strip():
        return None
    s = _ROOM_SAFE.sub("", str(raw).strip())[:64]
    return s or None


def _resolve_in_db(
    user_id: str,
    figure_id: str,
    msg_share: bool | None,
    msg_room: str | None,
    msg_anon: bool | None,
) -> tuple[bool, str | None, bool]:
    with SessionLocal() as db:
        row = crud.get_emotion_share_pref(db, user_id, figure_id)
        share = bool(row.share_default) if row else False
        room = (row.default_room_id or None) if row else None
        anon = bool(row.anonymous_default) if row else False

        if msg_share is not None:
            share = bool(msg_share)
        if msg_room is not None:
            if str(msg_room).strip() == "":
                room = None
            else:
                new_r = sanitize_room_id(msg_room)
                if new_r:
                    room = new_r
        if msg_anon is not None:
            anon = bool(msg_anon)

        crud.upsert_emotion_share_pref(
            db,
            user_id,
            figure_id,
            share_default=share,
            default_room_id=room,
            anonymous_default=anon,
        )
        return share, room, anon


async def resolve_share_state(
    user_id: str,
    figure_id: str,
    msg_share: bool | None,
    msg_room: str | None,
    msg_anon: bool | None,
) -> tuple[bool, str | None, bool]:
    return await asyncio.to_thread(
        _resolve_in_db, user_id, figure_id, msg_share, msg_room, msg_anon
    )


async def maybe_publish_room_broadcast(
    mqtt,
    figure_id: str,
    user_id: str,
    session_id: str,
    user_text: str,
    emotion_result: EmotionResult,
    msg_share: bool | None,
    msg_room: str | None,
    msg_anon: bool | None,
) -> None:
    share, room_id, anonymous = await resolve_share_state(
        user_id, figure_id, msg_share, msg_room, msg_anon
    )
    if not share or not room_id:
        logger.debug(
            f"[EmotionBroadcast] skip | share={share} room={room_id!r} user={user_id}"
        )
        return

    topic = topics.emotion_broadcast_topic(room_id)
    preview = (user_text or "")[:200] if not anonymous else ""
    payload = EmotionBroadcast(
        figure_id=figure_id,
        room_id=room_id,
        emotion=emotion_result.emotion,
        confidence=emotion_result.confidence,
        timestamp=time.time(),
        session_id=session_id,
        anonymous=anonymous,
        user_id=None if anonymous else user_id,
        source_text="" if anonymous else preview,
    )
    await mqtt.publish(topic, payload.model_dump(mode="json"))
    # persist log for history query
    await asyncio.to_thread(
        _save_broadcast_log,
        figure_id,
        room_id,
        None if anonymous else user_id,
        session_id,
        str(emotion_result.emotion.value),
        float(emotion_result.confidence),
        anonymous,
        "" if anonymous else preview,
    )
    logger.info(f"[EmotionBroadcast] published → {topic} anonymous={anonymous}")


def _save_broadcast_log(
    figure_id: str,
    room_id: str,
    user_id: str | None,
    session_id: str | None,
    emotion: str,
    confidence: float,
    anonymous: bool,
    source_text: str,
) -> None:
    with SessionLocal() as db:
        crud.add_emotion_broadcast_log(
            db,
            figure_id,
            room_id,
            user_id=user_id,
            session_id=session_id,
            emotion=emotion,
            confidence=confidence,
            anonymous=anonymous,
            source_text=source_text,
        )
