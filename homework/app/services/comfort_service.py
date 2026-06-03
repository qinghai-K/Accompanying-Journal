"""
Comfort relay via MQTT.

Clients publish to BASE comfort send topic with room_id in payload:
  - figure/{FIGURE_ID}/comfort/send

Server rebroadcasts to:
  - figure/{FIGURE_ID}/room/{room_id}/comfort/message
"""
import time
from loguru import logger

from app.mqtt import topics
from app.models.schemas import ComfortSend, ComfortMessage
from app.services.emotion_broadcast_service import sanitize_room_id


class ComfortService:
    def __init__(self, mqtt):
        self._mqtt = mqtt
        mqtt.subscribe(topics.COMFORT_SEND, self.handle_send)

    async def handle_send(self, topic: str, data: dict):
        try:
            msg = ComfortSend(**data)
        except Exception as e:
            logger.warning(f"[Comfort] invalid send: {e}")
            return
        room_id = sanitize_room_id(msg.room_id)
        if not room_id:
            return
        payload = ComfortMessage(
            figure_id=msg.figure_id,
            room_id=room_id,
            from_user_id=msg.from_user_id,
            to_user_id=msg.to_user_id,
            text=msg.text,
            timestamp=time.time(),
        )
        await self._mqtt.publish(topics.comfort_message_topic(room_id), payload.model_dump(mode="json"))
