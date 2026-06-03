"""
Room emotion history via MQTT.

Clients publish requests to:
  - figure/{FIGURE_ID}/emotion/history/get

Server responds to:
  - figure/{FIGURE_ID}/emotion/history/response

Each message includes room_id + request_id so clients can correlate.
"""
import asyncio
import time
from loguru import logger

from app.db.database import SessionLocal
from app.db import crud
from app.mqtt import topics
from app.models.schemas import EmotionHistoryRequest, EmotionHistoryResponse
from app.services.emotion_broadcast_service import sanitize_room_id


class EmotionHistoryService:
    def __init__(self, mqtt):
        self._mqtt = mqtt
        mqtt.subscribe(topics.EMOTION_HISTORY_GET, self.handle_get)

    async def handle_get(self, topic: str, data: dict):
        try:
            req = EmotionHistoryRequest(**data)
        except Exception as e:
            logger.warning(f"[EmotionHistory] invalid request: {e}")
            return

        room_id = sanitize_room_id(req.room_id)
        if not room_id:
            resp = EmotionHistoryResponse(
                figure_id=req.figure_id,
                room_id=req.room_id,
                request_id=req.request_id,
                ok=False,
                error="invalid room_id",
                timestamp=time.time(),
            )
            await self._mqtt.publish(topics.EMOTION_HISTORY_RESPONSE, resp.model_dump(mode="json"))
            return

        limit = max(1, min(int(req.limit or 20), 200))

        def _run():
            with SessionLocal() as db:
                return crud.get_recent_emotion_broadcasts(db, req.figure_id, room_id, limit=limit)

        rows = await asyncio.to_thread(_run)
        items = [
            {
                "figure_id": r.figure_id,
                "room_id": r.room_id,
                "emotion": r.emotion,
                "confidence": float(r.confidence or 0.0),
                "timestamp": r.created_at.timestamp() if r.created_at else 0.0,
                "session_id": r.session_id,
                "anonymous": bool(r.anonymous),
                "user_id": r.user_id,
                "source_text": r.source_text or "",
            }
            for r in rows
        ]

        resp = EmotionHistoryResponse(
            figure_id=req.figure_id,
            room_id=room_id,
            request_id=req.request_id,
            ok=True,
            items=items,
            timestamp=time.time(),
        )
        await self._mqtt.publish(topics.EMOTION_HISTORY_RESPONSE, resp.model_dump(mode="json"))

