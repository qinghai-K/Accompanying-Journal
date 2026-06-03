from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Tuple


@dataclass(frozen=True)
class EmotionValueResult:
    """Quantified 'emotional value' derived from facial expression."""

    dominant_emotion: str
    confidence: float
    emotion_scores: Dict[str, float]
    value_0_100: int
    valence_minus1_1: float
    arousal_0_1: float
    explanation_zh: str


# Common emotion labels used by popular FER models (e.g., DeepFace, FER+).
_KNOWN_EMOTIONS = (
    "angry",
    "disgust",
    "fear",
    "happy",
    "sad",
    "surprise",
    "neutral",
)

# FER+ ONNX outputs longer names; map to valence/arousal keys above.
_FERPLUS_ALIASES = {
    "happiness": "happy",
    "sadness": "sad",
    "anger": "angry",
    "surprised": "surprise",
    "contempt": "disgust",
}


def normalize_emotion_label(label: str) -> str:
    """Map model-specific labels (e.g. FER+ happiness) to canonical names."""
    dom = (label or "neutral").lower().strip()
    return _FERPLUS_ALIASES.get(dom, dom if dom in _KNOWN_EMOTIONS else "neutral")


def normalize_emotion_scores(scores: Dict[str, float]) -> Dict[str, float]:
    out: Dict[str, float] = {}
    for k, v in scores.items():
        nk = normalize_emotion_label(k)
        out[nk] = out.get(nk, 0.0) + float(v)
    return out


def _clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def _safe_prob_map(emotion_scores: Dict[str, float]) -> Dict[str, float]:
    # Normalize to 0..1 in case model returns percentages.
    if not emotion_scores:
        return {}
    max_v = max(emotion_scores.values()) if emotion_scores else 0.0
    if max_v > 1.5:  # likely 0..100
        return {k: float(v) / 100.0 for k, v in emotion_scores.items()}
    return {k: float(v) for k, v in emotion_scores.items()}


def emotion_to_valence_arousal(emotion_scores: Dict[str, float]) -> Tuple[float, float]:
    """Convert emotion probabilities to (valence, arousal).

    - valence: [-1, 1], negative -> unpleasant, positive -> pleasant
    - arousal: [0, 1], calm -> 0, excited -> 1
    """
    p = _safe_prob_map(emotion_scores)

    # Valence weights: heuristic mapping.
    valence_w = {
        "happy": 0.95,
        "neutral": 0.05,
        "surprise": 0.20,
        "sad": -0.75,
        "angry": -0.85,
        "fear": -0.80,
        "disgust": -0.90,
    }
    # Arousal weights: heuristic mapping.
    arousal_w = {
        "happy": 0.65,
        "neutral": 0.20,
        "surprise": 0.85,
        "sad": 0.35,
        "angry": 0.80,
        "fear": 0.90,
        "disgust": 0.60,
    }

    val = 0.0
    aro = 0.0
    total = 0.0
    for k, v in p.items():
        if k not in valence_w:
            continue
        vv = float(v)
        total += vv
        val += vv * valence_w[k]
        aro += vv * arousal_w[k]

    if total <= 1e-9:
        return 0.0, 0.2

    val /= total
    aro /= total
    return _clamp(val, -1.0, 1.0), _clamp(aro, 0.0, 1.0)


def valence_to_value_0_100(valence_minus1_1: float) -> int:
    """Map valence [-1,1] to integer [0,100]."""
    v = _clamp(valence_minus1_1, -1.0, 1.0)
    return int(round((v + 1.0) * 50.0))


def explain_value_zh(valence: float, arousal: float, dominant_emotion: str) -> str:
    if dominant_emotion == "happy":
        return "面部表情更偏积极/愉悦，情绪价值较高。"
    if dominant_emotion in ("sad", "fear"):
        return "面部表情更偏低落/不安，情绪价值偏低，建议给予安抚与支持。"
    if dominant_emotion in ("angry", "disgust"):
        return "面部表情更偏负向/排斥，情绪价值较低，建议先降温沟通。"
    if dominant_emotion == "surprise":
        return "面部表情更偏惊讶，情绪价值中等偏上/偏下取决于语境，可结合语音/文本确认。"
    return "面部表情偏中性，情绪价值居中，可结合语音/文本进一步判断。"


def compute_emotion_value(
    dominant_emotion: str,
    confidence: float,
    emotion_scores: Dict[str, float],
) -> EmotionValueResult:
    from main.face_emotion.emotion_pick import build_face_expression_profile

    profile = build_face_expression_profile(emotion_scores)
    conf = float(confidence) if confidence is not None else profile.confidence
    conf = _clamp(conf, 0.0, 1.0)

    return EmotionValueResult(
        dominant_emotion=profile.canonical,
        confidence=conf,
        emotion_scores=_safe_prob_map(profile.emotion_scores),
        value_0_100=profile.value_0_100,
        valence_minus1_1=profile.valence_minus1_1,
        arousal_0_1=profile.arousal_0_1,
        explanation_zh=profile.explanation_zh,
    )

