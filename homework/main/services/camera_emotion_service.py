from __future__ import annotations

import asyncio
import time
from typing import Optional

from loguru import logger

from app.config import settings
from app.models.enums import Emotion
from app.models.schemas import FaceEmotionValue
from app.mqtt import topics
from app.mqtt.client import MQTTClient
from app.services.expression_service import get_expression


def _map_vision_emotion_to_app(dominant: str) -> Emotion:
    d = (dominant or "").lower().strip()
    if d in ("happy", "happiness"):
        return Emotion.HAPPY
    if d in ("sad", "sadness"):
        return Emotion.SAD
    if d in ("angry", "anger"):
        return Emotion.ANGRY
    if d in ("surprise", "surprised"):
        return Emotion.SURPRISED
    if d in ("fear", "disgust", "contempt"):
        return Emotion.ANXIOUS
    return Emotion.NEUTRAL


class CameraEmotionService:
    """摄像头实时表情识别服务（通过 MQTT 发布）。"""

    def __init__(self, mqtt: MQTTClient):
        self._mqtt = mqtt
        self._task: Optional[asyncio.Task] = None
        self._stop = asyncio.Event()
        self._last_publish_ts = 0.0

    @property
    def is_running(self) -> bool:
        return self._task is not None and not self._task.done()

    async def start(self):
        if self._task is not None:
            return
        self._stop.clear()
        self._task = asyncio.create_task(self._run(), name="camera_emotion_service")
        logger.info("[CameraEmotionService] started")

    async def stop(self):
        if self._task is None:
            return
        self._stop.set()
        try:
            await asyncio.wait_for(self._task, timeout=5)
        except Exception:
            self._task.cancel()
        finally:
            self._task = None
            logger.info("[CameraEmotionService] stopped")

    async def _run(self):
        try:
            import cv2  # type: ignore
        except Exception as e:
            logger.error(f"[CameraEmotionService] missing opencv-python: {e}")
            return

        # Prefer lightweight ONNX FER+ pipeline (no TensorFlow).
        try:
            from main.face_emotion.emotion_value import compute_emotion_value
            from main.face_emotion.ferplus_onnx import FerplusOnnx, ensure_ferplus_model
        except Exception as e:
            logger.error(f"[CameraEmotionService] import vision deps failed: {e}")
            return

        # On Windows, CAP_DSHOW is usually more stable than MSMF.
        try:
            cap_backend = cv2.CAP_DSHOW  # type: ignore[attr-defined]
            cap = cv2.VideoCapture(int(settings.CAMERA_INDEX), cap_backend)
        except Exception:
            cap = cv2.VideoCapture(int(settings.CAMERA_INDEX))
        if not cap.isOpened():
            logger.error(f"[CameraEmotionService] cannot open camera index={settings.CAMERA_INDEX}")
            return

        analyze_interval = 1.0 / max(0.1, float(settings.CAMERA_ANALYZE_FPS))
        publish_interval = max(0.05, float(settings.CAMERA_PUBLISH_INTERVAL_MS) / 1000.0)
        next_analyze = 0.0

        logger.info(
            "[CameraEmotionService] camera opened "
            f"index={settings.CAMERA_INDEX} analyze_fps={settings.CAMERA_ANALYZE_FPS}"
        )

        # Face detector (OpenCV Haar cascade)
        face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        fer = None
        try:
            model_path = ensure_ferplus_model(insecure_ssl=bool(settings.CAMERA_MODEL_INSECURE_SSL))
            fer = FerplusOnnx(model_path)
            logger.info(f"[CameraEmotionService] FER+ model ready: {model_path}")
        except Exception as e:
            # 不让整个后端因为模型下载失败而挂掉：降级为 neutral 输出（仍会发布，便于联调）
            logger.error(f"[CameraEmotionService] FER+ model init failed, fallback to neutral-only: {e}")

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

                face_count = 0
                face_detected = False
                try:
                    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                    faces = face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(60, 60))
                    face_count = int(len(faces))
                    if fer is None:
                        dominant = "neutral"
                        conf = 0.0
                        scores = {"neutral": 1.0}
                        face_detected = face_count > 0
                    elif len(faces) == 0:
                        if not settings.CAMERA_PUBLISH_WHEN_NO_FACE:
                            if settings.CAMERA_ENFORCE_DETECTION:
                                raise RuntimeError("no face detected")
                            await asyncio.sleep(0.01)
                            continue
                        dominant = "neutral"
                        conf = 0.0
                        scores = {"neutral": 1.0}
                        face_detected = False
                    else:
                        face_detected = True
                        # pick the largest face
                        x, y, w, h = max(faces, key=lambda r: int(r[2]) * int(r[3]))
                        face = gray[y : y + h, x : x + w]
                        face64 = cv2.resize(face, (64, 64), interpolation=cv2.INTER_AREA)
                        pred = fer.predict_gray64(face64)
                        dominant = pred.dominant
                        conf = pred.confidence
                        scores = pred.scores
                except Exception as e:
                    logger.debug(f"[CameraEmotionService] analyze skipped: {e}")
                    await asyncio.sleep(0.01)
                    continue

                # Rate-limit publish
                if now - self._last_publish_ts < publish_interval:
                    continue
                self._last_publish_ts = now

                app_emotion = _map_vision_emotion_to_app(dominant)
                value_res = compute_emotion_value(str(dominant), float(conf), dict(scores))

                msg = FaceEmotionValue(
                    figure_id=settings.FIGURE_ID,
                    emotion=app_emotion,
                    confidence=float(value_res.confidence),
                    dominant_emotion=value_res.dominant_emotion,
                    emotion_scores=value_res.emotion_scores,
                    value_0_100=int(value_res.value_0_100),
                    valence_minus1_1=float(value_res.valence_minus1_1),
                    arousal_0_1=float(value_res.arousal_0_1),
                    explanation_zh=str(value_res.explanation_zh),
                    timestamp=now,
                    face_detected=bool(face_detected),
                    face_count=int(face_count),
                )

                await self._mqtt.publish(
                    topics.EMOTION_FACE,
                    {
                        "figure_id": settings.FIGURE_ID,
                        "emotion": msg.emotion.value,
                        "confidence": msg.confidence,
                        "source": "camera",
                        "timestamp": msg.timestamp,
                        "face_detected": msg.face_detected,
                        "face_count": msg.face_count,
                        "dominant_emotion": msg.dominant_emotion,
                    },
                )
                await self._mqtt.publish(topics.EMOTION_VALUE_FACE, msg.model_dump(mode="json"))
                exp = await get_expression(settings.FIGURE_ID, msg.emotion)
                await self._mqtt.publish(topics.EXPRESSION_STATE, exp.model_dump(mode="json"))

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


async def _dev_main():
    """本机快速验证：只启动 MQTT + 摄像头服务。"""
    mqtt = MQTTClient()
    await mqtt.connect()
    svc = CameraEmotionService(mqtt)
    await svc.start()
    try:
        await asyncio.get_event_loop().create_future()
    finally:
        await svc.stop()
        await mqtt.disconnect()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(_dev_main()))

