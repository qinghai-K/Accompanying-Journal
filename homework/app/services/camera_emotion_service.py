from __future__ import annotations

import asyncio
import time
from typing import Optional

from loguru import logger

from app.config import settings
from app.mqtt.client import MQTTClient
from app.services.face_emotion_engine import FaceEmotionEngine


class CameraEmotionService:
    """Local webcam loop (optional). Browser frames use FaceEmotionEngine via HTTP API."""

    def __init__(self, mqtt: MQTTClient, engine: FaceEmotionEngine):
        self._engine = engine
        self._task: Optional[asyncio.Task] = None
        self._stop = asyncio.Event()

    @property
    def is_running(self) -> bool:
        return self._task is not None and not self._task.done()

    @property
    def model_ready(self) -> bool:
        return self._engine.model_ready

    async def start(self) -> None:
        if not settings.CAMERA_USE_LOCAL_WEBCAM:
            await self._engine.ensure_ready()
            logger.info("[CameraEmotionService] local webcam disabled (browser upload mode)")
            return
        if self._task is not None:
            return
        self._stop.clear()
        self._task = asyncio.create_task(self._run(), name="camera_emotion_service")
        logger.info("[CameraEmotionService] local webcam started")

    async def stop(self) -> None:
        if self._task is None:
            return
        self._stop.set()
        try:
            await asyncio.wait_for(self._task, timeout=5)
        except Exception:
            self._task.cancel()
        finally:
            self._task = None
            logger.info("[CameraEmotionService] local webcam stopped")

    async def _run(self) -> None:
        try:
            import cv2  # type: ignore
        except Exception as e:
            logger.error(f"[CameraEmotionService] missing opencv-python: {e}")
            return

        if not await self._engine.ensure_ready():
            logger.error("[CameraEmotionService] FER+ engine not ready")
            return

        try:
            cap_backend = cv2.CAP_DSHOW  # type: ignore[attr-defined]
            cap = cv2.VideoCapture(int(settings.CAMERA_INDEX), cap_backend)
        except Exception:
            cap = cv2.VideoCapture(int(settings.CAMERA_INDEX))
        if not cap.isOpened():
            logger.error(f"[CameraEmotionService] cannot open camera index={settings.CAMERA_INDEX}")
            return

        analyze_interval = 1.0 / max(0.1, float(settings.CAMERA_ANALYZE_FPS))
        next_analyze = 0.0

        logger.info(
            "[CameraEmotionService] camera opened "
            f"index={settings.CAMERA_INDEX} analyze_fps={settings.CAMERA_ANALYZE_FPS}"
        )

        try:
            while not self._stop.is_set():
                ok, frame = cap.read()
                if not ok:
                    await asyncio.sleep(0.05)
                    continue

                if settings.CAMERA_DEBUG_WINDOW:
                    cv2.imshow("AI Figure - CameraEmotionService", frame)
                    cv2.waitKey(1)

                now = time.time()
                if now < next_analyze:
                    await asyncio.sleep(0.001)
                    continue
                next_analyze = now + analyze_interval

                await self._engine.analyze_bgr_and_publish(frame, source="camera")
        finally:
            try:
                cap.release()
            except Exception:
                pass
            if settings.CAMERA_DEBUG_WINDOW:
                try:
                    cv2.destroyAllWindows()
                except Exception:
                    pass
