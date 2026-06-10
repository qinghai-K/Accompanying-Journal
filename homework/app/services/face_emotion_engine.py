"""Face emotion analysis (DeepFace or FER+) + MQTT publish."""

from __future__ import annotations



import asyncio

import time

from typing import Any, Optional



import numpy as np

from loguru import logger



from app.config import settings

from app.models.enums import Emotion

from app.models.schemas import FaceEmotionValue

from app.mqtt import topics

from app.mqtt.client import MQTTClient

from app.services.expression_service import get_expression





def map_vision_emotion_to_app(dominant: str) -> Emotion:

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





class FaceEmotionEngine:

    """Photo / camera emotion via DeepFace (default) or FER+ ONNX fallback."""



    def __init__(self, mqtt: MQTTClient):

        self._mqtt = mqtt

        self._fer = None

        self._face_cascade = None

        self._model_ready = False

        self._backend = (settings.EMOTION_VISION_BACKEND or "deepface").lower().strip()

        self._init_lock = asyncio.Lock()

        self._last_publish_ts = 0.0

        self._browser_sessions = 0

        self._last_payload: dict[str, Any] | None = None



    @property

    def model_ready(self) -> bool:

        return self._model_ready



    @property

    def backend_name(self) -> str:

        return self._backend



    @property

    def browser_active(self) -> bool:

        return self._browser_sessions > 0



    @property

    def last_payload(self) -> dict[str, Any] | None:

        return self._last_payload



    def begin_browser_session(self) -> None:

        self._browser_sessions += 1



    def end_browser_session(self) -> None:

        self._browser_sessions = max(0, self._browser_sessions - 1)



    async def ensure_ready(self) -> bool:

        async with self._init_lock:

            if self._model_ready:

                return True



            if self._backend == "deepface":

                try:

                    ok = await asyncio.to_thread(self._init_deepface)

                    if ok:

                        self._model_ready = True

                        logger.info("[FaceEmotionEngine] DeepFace emotion model ready")

                        return True

                    logger.warning("[FaceEmotionEngine] DeepFace init failed, trying FER+")

                except Exception as e:

                    logger.warning(f"[FaceEmotionEngine] DeepFace unavailable: {e}")



            self._backend = "ferplus"

            return await asyncio.to_thread(self._init_ferplus)



    def _init_deepface(self) -> bool:

        from main.face_emotion.deepface_backend import warmup_deepface



        return warmup_deepface()



    def _init_ferplus(self) -> bool:

        try:

            import cv2  # type: ignore

            from main.face_emotion.ferplus_onnx import FerplusOnnx, ensure_ferplus_model

        except Exception as e:

            logger.error(f"[FaceEmotionEngine] FER+ import failed: {e}")

            return False



        self._face_cascade = cv2.CascadeClassifier(

            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"

        )

        try:

            model_path = ensure_ferplus_model(insecure_ssl=bool(settings.CAMERA_MODEL_INSECURE_SSL))

            self._fer = FerplusOnnx(model_path)

            self._model_ready = True

            logger.info(f"[FaceEmotionEngine] FER+ ready: {model_path}")

        except Exception as e:

            self._model_ready = False

            self._fer = None

            logger.error(f"[FaceEmotionEngine] FER+ init failed: {e}")

        return self._model_ready



    def _detect_faces_haar(self, gray) -> list:

        import cv2  # type: ignore



        if self._face_cascade is None:

            self._face_cascade = cv2.CascadeClassifier(

                cv2.data.haarcascades + "haarcascade_frontalface_default.xml"

            )

        faces = self._face_cascade.detectMultiScale(

            gray, scaleFactor=1.05, minNeighbors=3, minSize=(32, 32)

        )

        return list(faces)



    def _analyze_bgr(self, frame: np.ndarray, *, mirror: bool = False) -> dict[str, Any]:

        import cv2  # type: ignore



        if mirror:

            frame = cv2.flip(frame, 1)



        if self._backend == "deepface":

            from main.face_emotion.deepface_backend import analyze_bgr_deepface



            return analyze_bgr_deepface(frame)



        return self._analyze_bgr_ferplus(frame)



    def _analyze_bgr_ferplus(self, frame: np.ndarray) -> dict[str, Any]:

        import cv2  # type: ignore



        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

        gray = cv2.equalizeHist(gray)

        faces = self._detect_faces_haar(gray)

        face_count = len(faces)

        if self._fer is None:

            return {

                "dominant": "neutral",

                "confidence": 0.0,

                "scores": {"neutral": 1.0},

                "face_detected": face_count > 0,

                "face_count": face_count,

                "backend": "ferplus",

            }

        if face_count == 0:

            if not settings.CAMERA_PUBLISH_WHEN_NO_FACE:

                raise RuntimeError("no face detected")

            return {

                "dominant": "neutral",

                "confidence": 0.0,

                "scores": {"neutral": 1.0},

                "face_detected": False,

                "face_count": 0,

                "backend": "ferplus",

            }



        x, y, w, h = max(faces, key=lambda r: int(r[2]) * int(r[3]))

        pad = int(0.18 * max(w, h))

        H, W = gray.shape[:2]

        x1 = max(0, x - pad)

        y1 = max(0, y - pad)

        x2 = min(W, x + w + pad)

        y2 = min(H, y + h + pad)

        face = gray[y1:y2, x1:x2]

        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))

        face64 = cv2.resize(clahe.apply(face), (64, 64), interpolation=cv2.INTER_AREA)

        pred = self._fer.predict_gray64(face64)

        return {

            "dominant": pred.dominant,

            "confidence": pred.confidence,

            "scores": pred.scores,

            "face_detected": True,

            "face_count": face_count,

            "backend": "ferplus",

        }



    async def analyze_jpeg(

        self, jpeg_bytes: bytes, *, source: str = "browser", mirror: bool | None = None

    ) -> tuple[dict[str, Any], bool]:

        await self.ensure_ready()

        now = time.time()

        if mirror is None:

            mirror = source == "browser" and settings.CAMERA_MIRROR_BROWSER



        try:

            import cv2  # type: ignore

        except Exception as e:

            logger.error(f"[FaceEmotionEngine] opencv missing: {e}")

            return {"ok": False, "error": str(e)}, False



        arr = np.frombuffer(jpeg_bytes, dtype=np.uint8)

        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)

        if frame is None:

            return {"ok": False, "error": "decode failed"}, False



        try:

            result = await asyncio.to_thread(self._analyze_bgr, frame, mirror=mirror)

        except Exception as e:

            if settings.CAMERA_ENFORCE_DETECTION:

                logger.debug(f"[FaceEmotionEngine] analyze skipped: {e}")

                return {"ok": False, "error": str(e)}, False

            result = {

                "dominant": "neutral",

                "confidence": 0.0,

                "scores": {"neutral": 1.0},

                "face_detected": False,

                "face_count": 0,

                "backend": self._backend,

            }



        payload = await self._build_payload(result, now, source=source)

        self._last_payload = payload



        publish_interval = max(0.05, float(settings.CAMERA_PUBLISH_INTERVAL_MS) / 1000.0)

        published = False

        force_pub = source in ("browser", "photo")

        if force_pub or (now - self._last_publish_ts >= publish_interval):

            await self._publish_payload(payload, result, now, source=source)

            self._last_publish_ts = now

            published = True



        logger.info(

            f"[FaceEmotionEngine] {self._backend} {source} "

            f"expr={payload.get('expression_en')} val={payload.get('value_0_100')} "

            f"face={payload.get('face_detected')}"

        )

        return payload, published



    async def analyze_jpeg_and_publish(self, jpeg_bytes: bytes, *, source: str = "browser") -> bool:

        _, published = await self.analyze_jpeg(jpeg_bytes, source=source)

        return published



    async def analyze_bgr_and_publish(self, frame: np.ndarray, *, source: str = "camera") -> bool:

        await self.ensure_ready()

        now = time.time()

        try:

            result = await asyncio.to_thread(self._analyze_bgr, frame, mirror=False)

        except Exception as e:

            logger.debug(f"[FaceEmotionEngine] analyze skipped: {e}")

            return False



        publish_interval = max(0.05, float(settings.CAMERA_PUBLISH_INTERVAL_MS) / 1000.0)

        if now - self._last_publish_ts < publish_interval:

            return False



        payload = await self._build_payload(result, now, source=source)

        self._last_payload = payload

        await self._publish_payload(payload, result, now, source=source)

        self._last_publish_ts = now

        return True



    async def _build_payload(self, result: dict[str, Any], timestamp: float, *, source: str) -> dict[str, Any]:

        from main.face_emotion.emotion_pick import build_face_expression_profile



        scores = dict(result["scores"])

        profile = build_face_expression_profile(

            scores,

            fer_label=str(result.get("dominant", "neutral")),

            backend=str(result.get("backend", self._backend)),

        )

        app_emotion = map_vision_emotion_to_app(profile.canonical)



        return {

            "ok": True,

            "figure_id": settings.FIGURE_ID,

            "emotion": app_emotion.value,

            "confidence": float(profile.confidence),

            "dominant_emotion": profile.canonical,

            "fer_label": profile.fer_label,

            "expression_en": profile.display_en,

            "expression_zh": profile.display_en,

            "mood_en": profile.display_en,

            "mood_zh": profile.display_en,

            "emotion_scores": profile.emotion_scores,

            "value_0_100": int(profile.value_0_100),

            "valence_minus1_1": float(profile.valence_minus1_1),

            "arousal_0_1": float(profile.arousal_0_1),

            "explanation_en": str(profile.explanation_en),

            "explanation_zh": str(profile.explanation_en),

            "timestamp": timestamp,

            "face_detected": bool(result["face_detected"]),

            "face_count": int(result["face_count"]),

            "source": source,

            "model_ready": self._model_ready,

            "emotion_model": profile.backend,

        }



    async def _publish_payload(

        self, payload: dict[str, Any], result: dict[str, Any], timestamp: float, *, source: str

    ) -> None:

        app_emotion = map_vision_emotion_to_app(str(payload["dominant_emotion"]))

        msg = FaceEmotionValue(

            figure_id=settings.FIGURE_ID,

            emotion=app_emotion,

            confidence=float(payload["confidence"]),

            dominant_emotion=str(payload["dominant_emotion"]),

            emotion_scores=dict(payload["emotion_scores"]),

            value_0_100=int(payload["value_0_100"]),

            valence_minus1_1=float(payload["valence_minus1_1"]),

            arousal_0_1=float(payload["arousal_0_1"]),

            explanation_zh=str(payload["explanation_zh"]),

            timestamp=timestamp,

            face_detected=bool(payload["face_detected"]),

            face_count=int(payload["face_count"]),

        )



        await self._mqtt.publish(

            topics.EMOTION_FACE,

            {

                "figure_id": settings.FIGURE_ID,

                "emotion": msg.emotion.value,

                "confidence": msg.confidence,

                "source": source,

                "timestamp": msg.timestamp,

                "face_detected": msg.face_detected,

                "face_count": msg.face_count,

                "dominant_emotion": msg.dominant_emotion,

                "expression_en": payload.get("expression_en"),

                "mood_en": payload.get("mood_en"),

                "value_0_100": payload.get("value_0_100"),

                "explanation_en": payload.get("explanation_en"),

                "emotion_scores": payload.get("emotion_scores"),

                "emotion_model": payload.get("emotion_model"),

                "model_ready": self._model_ready,

            },

        )

        await self._mqtt.publish(topics.EMOTION_VALUE_FACE, msg.model_dump(mode="json"))

        exp = await get_expression(settings.FIGURE_ID, msg.emotion)

        await self._mqtt.publish(topics.EXPRESSION_STATE, exp.model_dump(mode="json"))





_engine: Optional[FaceEmotionEngine] = None





def init_face_emotion_engine(mqtt: MQTTClient) -> FaceEmotionEngine:

    global _engine

    _engine = FaceEmotionEngine(mqtt)

    return _engine





def get_face_emotion_engine() -> FaceEmotionEngine:

    if _engine is None:

        raise RuntimeError("FaceEmotionEngine not initialized")

    return _engine

