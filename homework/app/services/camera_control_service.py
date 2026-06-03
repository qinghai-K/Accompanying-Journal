"""MQTT control for webcam face / emotion pipeline."""
from __future__ import annotations

import time
from typing import TYPE_CHECKING

from loguru import logger

from app.config import settings
from app.mqtt import topics

if TYPE_CHECKING:
    from app.mqtt.client import MQTTClient
    from app.services.camera_emotion_service import CameraEmotionService
    from app.services.face_emotion_engine import FaceEmotionEngine


class CameraControlService:
    """Subscribe to figure/{id}/camera/control and start/stop face emotion."""

    def __init__(
        self,
        mqtt: "MQTTClient",
        camera: "CameraEmotionService",
        engine: "FaceEmotionEngine",
    ):
        self._mqtt = mqtt
        self._camera = camera
        self._engine = engine
        mqtt.subscribe(topics.CAMERA_CONTROL, self._on_control)

    async def _publish_state(self, running: bool, detail: str = "") -> None:
        await self._mqtt.publish(
            topics.CAMERA_STATE,
            {
                "figure_id": settings.FIGURE_ID,
                "running": running,
                "detail": detail,
                "model_ready": self._engine.model_ready,
                "browser_mode": settings.CAMERA_USE_BROWSER,
                "timestamp": time.time(),
            },
        )

    async def _on_control(self, topic: str, data: dict) -> None:
        action = (data.get("action") or "").strip().lower()
        if action not in ("start", "stop"):
            logger.warning(f"[CameraControl] unknown action: {action!r}")
            await self._publish_state(self._is_active(), f"unknown action: {action}")
            return

        try:
            if action == "start":
                if settings.CAMERA_USE_BROWSER:
                    self._engine.begin_browser_session()
                    await self._engine.ensure_ready()
                await self._camera.start()
                mode = "browser upload" if settings.CAMERA_USE_BROWSER else "local webcam"
                await self._publish_state(True, f"face emotion started ({mode})")
                logger.info(f"[CameraControl] started ({mode})")
            else:
                if settings.CAMERA_USE_BROWSER:
                    self._engine.end_browser_session()
                await self._camera.stop()
                await self._publish_state(False, "face emotion stopped")
                logger.info("[CameraControl] stopped")
        except Exception as e:
            logger.error(f"[CameraControl] {action} failed: {e}")
            await self._publish_state(self._is_active(), str(e))

    def _is_active(self) -> bool:
        return self._camera.is_running or self._engine.browser_active
