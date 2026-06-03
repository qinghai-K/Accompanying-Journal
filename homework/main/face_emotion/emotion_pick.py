"""FER+ scores → English label. Uses score competition + FER dominant (not always Neutral)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Tuple

from main.face_emotion.emotion_value import normalize_emotion_label, normalize_emotion_scores


def _clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def _norm_fer_scores(scores: Dict[str, float]) -> Dict[str, float]:
    raw = {k.lower(): max(0.0, float(v)) for k, v in scores.items()}
    total = sum(raw.values()) or 1.0
    if total > 1.5:
        raw = {k: v / 100.0 for k, v in raw.items()}
        total = sum(raw.values()) or 1.0
    return {k: v / total for k, v in raw.items()}


def _g(p: Dict[str, float], *keys: str) -> float:
    return sum(p.get(k, 0.0) for k in keys)


def refine_ferplus_dominant(scores: Dict[str, float]) -> Tuple[str, float]:
    """Raw FER+ argmax (used for logging only)."""
    p = _norm_fer_scores(scores)
    if not p:
        return "neutral", 0.0
    dom = max(p, key=p.get)
    return dom, p[dom]


@dataclass(frozen=True)
class FaceExpressionProfile:
    fer_label: str
    display_en: str
    canonical: str
    confidence: float
    value_0_100: int
    valence_minus1_1: float
    arousal_0_1: float
    explanation_en: str
    emotion_scores: Dict[str, float]
    backend: str = "ferplus"

    @property
    def display_zh(self) -> str:
        return self.display_en

    @property
    def explanation_zh(self) -> str:
        return self.explanation_en


def _competition(p: Dict[str, float]) -> List[Tuple[str, str, float]]:
    """(display_en, canonical, strength) — highest strength wins."""
    happy = _g(p, "happiness", "happy")
    surprise = _g(p, "surprise", "surprised")
    neutral = _g(p, "neutral")
    sad = _g(p, "sadness", "sad")
    angry = _g(p, "anger", "angry")
    fear = _g(p, "fear")
    disgust = _g(p, "disgust", "contempt")

    return [
        ("Big smile", "happy", happy * 1.9 + surprise * 0.9 + (0.12 if happy >= 0.26 else 0)),
        ("Happy", "happy", happy * 1.55 + surprise * 0.3),
        ("Slight smile", "happy", happy * 1.15),
        ("Surprised", "surprise", surprise * 2.0 + happy * 0.2),
        ("Angry", "angry", angry * 2.0),
        ("Sad", "sad", sad * 1.6 if sad >= 0.26 else sad * 0.4),
        ("Fearful", "fear", fear * 1.8),
        ("Disgusted", "disgust", disgust * 1.7),
        ("Neutral", "neutral", neutral * 1.0),
    ]


def _classify_display_en(p: Dict[str, float], fer_dom: str) -> Tuple[str, str]:
    happy = _g(p, "happiness", "happy")
    neutral = _g(p, "neutral")
    sad = _g(p, "sadness", "sad")
    surprise = _g(p, "surprise", "surprised")
    angry = _g(p, "anger", "angry")

    ranked = sorted(_competition(p), key=lambda x: -x[2])
    best_label, best_canon, best_strength = ranked[0]
    second_strength = ranked[1][2] if len(ranked) > 1 else 0.0

    # Happiness path (must beat neutral share, not only raw FER neutral)
    if happy >= 0.17 and (fer_dom == "happiness" or happy >= neutral * 0.62):
        if happy >= 0.30 and (surprise >= 0.10 or fer_dom == "happiness"):
            return "Big smile", "happy"
        if happy >= 0.17:
            return "Happy", "happy"
    if happy >= 0.13 and happy > neutral and happy > sad:
        return "Slight smile", "happy"

    if fer_dom == "surprise" and surprise >= 0.18:
        return "Surprised", "surprise"
    if fer_dom == "anger" and angry >= 0.20:
        return "Angry", "angry"

    # Sad only with clear evidence (avoid blank face → sad)
    if best_label == "Sad":
        if sad < 0.28 or sad <= neutral * 0.85:
            best_label, best_canon, best_strength = ranked[1][0], ranked[1][1], ranked[1][2]

    # Neutral wins only if no expression cleared the checks above
    if best_label == "Neutral":
        if neutral >= 0.38 and happy < 0.16 and sad < 0.24:
            return "Neutral", "neutral"
        if happy >= 0.14:
            return "Slight smile", "happy"

    # Map other FER dominants directly when competition is weak
    fer_map = {
        "surprise": ("Surprised", "surprise"),
        "anger": ("Angry", "angry"),
        "sadness": ("Sad", "sad") if sad >= 0.28 else ("Neutral", "neutral"),
        "fear": ("Fearful", "fear"),
        "disgust": ("Disgusted", "disgust"),
        "contempt": ("Disgusted", "disgust"),
    }
    if best_strength < 0.20 and fer_dom in fer_map:
        return fer_map[fer_dom]

    return best_label, best_canon


def _value_from_scores(p: Dict[str, float], display_en: str) -> Tuple[int, float, float]:
    """
    Continuous 0–100 meter from ALL FER+ probabilities (not locked when label is Neutral).
    happiness↑ → value↑ ; sadness/anger↑ → value↓
    """
    happy = _g(p, "happiness", "happy")
    surprise = _g(p, "surprise", "surprised")
    neutral = _g(p, "neutral")
    sad = _g(p, "sadness", "sad")
    angry = _g(p, "anger", "angry")
    fear = _g(p, "fear")
    disgust = _g(p, "disgust", "contempt")

    pos = happy * 80.0 + surprise * 32.0
    neg = sad * 62.0 + angry * 58.0 + fear * 52.0 + disgust * 48.0
    # Excess neutral (blank face) gently pulls toward mid-range
    center_pull = max(0.0, neutral - 0.40) * 10.0

    raw = 50.0 + pos - neg - center_pull

    # Small nudge when expression label is confident (on top of continuous base)
    raw += {
        "Big smile": 6.0,
        "Happy": 3.0,
        "Slight smile": 1.0,
        "Surprised": 2.0,
        "Sad": -4.0,
        "Angry": -5.0,
        "Fearful": -3.0,
        "Disgusted": -4.0,
    }.get(display_en, 0.0)

    value = int(round(_clamp(raw, 8.0, 92.0)))
    valence = _clamp((value - 50) / 50.0, -1.0, 1.0)
    arousal = _clamp(
        happy * 0.55 + surprise * 0.85 + angry * 0.75 + fear * 0.8 + neutral * 0.12,
        0.0,
        1.0,
    )
    return value, valence, arousal


def _top_scores_hint(p: Dict[str, float], n: int = 3) -> str:
    items = sorted(p.items(), key=lambda x: -x[1])[:n]
    return ", ".join(f"{k} {int(v * 100)}%" for k, v in items)


def _classify_deepface(p: Dict[str, float], dominant: str) -> Tuple[str, str]:
    """Trust DeepFace dominant label when confidence is reasonable."""
    dom = (dominant or "neutral").lower()
    happy = p.get("happy", 0.0)
    surprise = p.get("surprise", 0.0)
    sad = p.get("sad", 0.0)
    angry = p.get("angry", 0.0)

    if dom == "happy":
        if happy >= 0.35 or (happy >= 0.25 and surprise >= 0.08):
            return "Big smile", "happy"
        return "Happy", "happy"
    if dom == "surprise":
        return "Surprised", "surprise"
    if dom == "angry":
        return "Angry", "angry"
    if dom == "sad" and sad >= 0.22:
        return "Sad", "sad"
    if dom == "fear":
        return "Fearful", "fear"
    if dom == "disgust":
        return "Disgusted", "disgust"
    if dom == "neutral":
        if happy >= 0.22 and happy > sad:
            return "Happy", "happy"
        return "Neutral", "neutral"
    return _classify_display_en(p, dom)


def _explain_en(display_en: str, p: Dict[str, float], *, model: str = "") -> str:
    prefix = f"Model: {model}. " if model else ""
    base = {
        "Big smile": "Strong happy expression detected.",
        "Happy": "Happy expression detected.",
        "Slight smile": "Mild happy expression detected.",
        "Surprised": "Surprised expression detected.",
        "Angry": "Angry expression detected.",
        "Sad": "Sad expression detected.",
        "Fearful": "Fearful expression detected.",
        "Disgusted": "Disgusted expression detected.",
        "Neutral": "Relaxed / neutral face (value still tracks happy vs sad mix).",
    }.get(display_en, "Expression detected.")
    return f"{prefix}{base} ({_top_scores_hint(p)})"


def build_face_expression_profile(
    raw_scores: Dict[str, float],
    *,
    fer_label: str | None = None,
    backend: str = "ferplus",
) -> FaceExpressionProfile:
    p = _norm_fer_scores(raw_scores)
    if fer_label is None:
        fer_label, fer_conf = refine_ferplus_dominant(raw_scores)
    else:
        fer_conf = float(p.get(fer_label.lower(), 0.0) or max(p.values()) if p else 0.0)

    bk = (backend or "ferplus").lower()
    if bk == "deepface":
        display_en, canonical_hint = _classify_deepface(p, fer_label)
        conf = float(_clamp(fer_conf if fer_conf > 0 else max(p.values()), 0.0, 1.0))
    else:
        display_en, canonical_hint = _classify_display_en(p, fer_label)
        ranked = sorted(_competition(p), key=lambda x: -x[2])
        conf = float(_clamp(min(0.98, (ranked[0][2] if ranked else fer_conf) + 0.15), 0.0, 1.0))

    value, valence, arousal = _value_from_scores(p, display_en)

    return FaceExpressionProfile(
        fer_label=fer_label,
        display_en=display_en,
        canonical=normalize_emotion_label(canonical_hint),
        confidence=conf,
        value_0_100=value,
        valence_minus1_1=valence,
        arousal_0_1=arousal,
        explanation_en=_explain_en(display_en, p, model=bk),
        emotion_scores=normalize_emotion_scores(raw_scores),
        backend=bk,
    )
