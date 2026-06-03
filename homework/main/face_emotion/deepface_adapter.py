from __future__ import annotations

from typing import Any, Dict, Optional, Tuple


class DeepFaceNotInstalled(RuntimeError):
    pass


def _import_deepface():
    try:
        from deepface import DeepFace  # type: ignore
    except Exception as e:  # pragma: no cover
        raise DeepFaceNotInstalled(
            "未检测到 deepface 依赖。请先安装：pip install deepface opencv-python"
        ) from e
    return DeepFace


def analyze_image_emotion(
    image_path: str,
    *,
    enforce_detection: bool = True,
    detector_backend: str = "opencv",
) -> Tuple[str, float, Dict[str, float], Dict[str, Any]]:
    """Analyze facial emotion from an image file.

    Returns:
    - dominant_emotion: str
    - confidence: float (0..1)
    - emotion_scores: Dict[str, float] (0..1)
    - raw: Dict[str, Any] raw DeepFace output for debugging
    """
    DeepFace = _import_deepface()

    # DeepFace.analyze returns a dict or list[dict] depending on versions.
    result = DeepFace.analyze(
        img_path=image_path,
        actions=("emotion",),
        enforce_detection=enforce_detection,
        detector_backend=detector_backend,
    )

    if isinstance(result, list):
        if not result:
            raise RuntimeError("DeepFace 返回空结果。")
        result0 = result[0]
    else:
        result0 = result

    emotion_scores = result0.get("emotion") or {}
    dominant = result0.get("dominant_emotion") or "neutral"

    # Estimate confidence as max probability.
    conf = 0.0
    if isinstance(emotion_scores, dict) and emotion_scores:
        max_v = max(float(v) for v in emotion_scores.values())
        conf = max_v / 100.0 if max_v > 1.5 else max_v
        conf = max(0.0, min(1.0, conf))

    return str(dominant), float(conf), dict(emotion_scores), dict(result0)


def analyze_frame_emotion_bgr(
    frame_bgr: Any,
    *,
    enforce_detection: bool = True,
    detector_backend: str = "opencv",
) -> Tuple[str, float, Dict[str, float], Dict[str, Any]]:
    """Analyze facial emotion from an OpenCV BGR frame (numpy array)."""
    DeepFace = _import_deepface()

    result = DeepFace.analyze(
        img_path=frame_bgr,
        actions=("emotion",),
        enforce_detection=enforce_detection,
        detector_backend=detector_backend,
    )

    if isinstance(result, list):
        if not result:
            raise RuntimeError("DeepFace 返回空结果。")
        result0 = result[0]
    else:
        result0 = result

    emotion_scores = result0.get("emotion") or {}
    dominant = result0.get("dominant_emotion") or "neutral"

    conf = 0.0
    if isinstance(emotion_scores, dict) and emotion_scores:
        max_v = max(float(v) for v in emotion_scores.values())
        conf = max_v / 100.0 if max_v > 1.5 else max_v
        conf = max(0.0, min(1.0, conf))

    return str(dominant), float(conf), dict(emotion_scores), dict(result0)

