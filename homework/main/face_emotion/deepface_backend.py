"""DeepFace emotion analysis (better on real photos than FER+ ONNX)."""
from __future__ import annotations

from typing import Any, Dict

import numpy as np


def analyze_bgr_deepface(frame_bgr: np.ndarray) -> Dict[str, Any]:
    """
    Run DeepFace emotion on a BGR image (numpy).
    Returns same shape as FER+ path: dominant, confidence, scores, face_detected, face_count.
    """
    from deepface import DeepFace

    # enforce_detection=False: still runs detector; use opencv for speed
    raw = DeepFace.analyze(
        img_path=frame_bgr,
        actions=["emotion"],
        enforce_detection=True,
        detector_backend="opencv",
        align=True,
        silent=True,
    )
    items = raw if isinstance(raw, list) else [raw]
    if not items:
        return {
            "dominant": "neutral",
            "confidence": 0.0,
            "scores": {"neutral": 1.0},
            "face_detected": False,
            "face_count": 0,
        }

    obj = items[0]
    emotions = {k.lower(): float(v) for k, v in (obj.get("emotion") or {}).items()}
    total = sum(emotions.values()) or 1.0
    if total > 1.5:
        emotions = {k: v / 100.0 for k, v in emotions.items()}
        total = sum(emotions.values()) or 1.0
    scores = {k: v / total for k, v in emotions.items()}

    dominant = str(obj.get("dominant_emotion") or "neutral").lower()
    if dominant not in scores:
        dominant = max(scores, key=scores.get) if scores else "neutral"
    conf = float(scores.get(dominant, 0.0))

    return {
        "dominant": dominant,
        "confidence": conf,
        "scores": scores,
        "face_detected": True,
        "face_count": len(items),
        "backend": "deepface",
    }


def warmup_deepface() -> bool:
    """Pre-load DeepFace emotion weights (first run may download ~100MB)."""
    try:
        from deepface import DeepFace

        DeepFace.build_model("Emotion")
        return True
    except Exception:
        try:
            img = np.random.randint(0, 255, (160, 160, 3), dtype=np.uint8)
            analyze_bgr_deepface(img)
            return True
        except Exception:
            return False
