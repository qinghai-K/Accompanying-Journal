import re
from loguru import logger
from app.models.enums import Emotion
from app.models.schemas import EmotionResult
from app.integrations import qwen_emotion
from app.config import settings

# 快速本地情绪分类：关键词+规则，毫秒级返回，覆盖中英文常见情绪表达
# 注意：中文不用 \b 边界，直接子串匹配即可（关键词够长不会误触）
_QUICK_EMOTION_RULES: list[tuple[str, Emotion, float]] = [
    # happy
    (r"哈哈|嘿嘿|嘻嘻|呵呵|hh+|lol|lmao|笑死我了|笑死了|太好了|好开心|真高兴|好棒|好赞|nice|great|awesome|happy|wonderful|love it|好喜欢|太可爱|很开心|真开心", Emotion.HAPPY, 0.85),
    # sad
    (r"唉[~～]?$|^唉[~～]?|哎[~～]?$|^哎[~～]?|呜呜|哭了|流泪|难过|伤心|难受|好累|心累|郁闷|sad|unhappy|depress|sigh|好想哭|想哭|emo\b|好烦[啊呐]|不开心", Emotion.SAD, 0.80),
    # angry
    (r"滚蛋|烦死了|气死了|操你|cnm|fuck|shit|damn|\bhell\b|讨厌|别烦|够了|闭嘴|bitch|垃圾|废物|气人|可恶|混蛋|王八蛋", Emotion.ANGRY, 0.85),
    # surprised
    (r"哇[塞塞]?|天哪|天呐|天啊|真的假的|什么[？！!?]|what[?!]|wow|omg|no way|seriously|怎么可能|不是吧|真的吗|不会吧|居然|竟然", Emotion.SURPRISED, 0.82),
    # shy / tsundere
    (r"才不是|笨蛋|哼哼|人家|才没有|别误会|不是那样|害羞|embarrass|blush|shy|少啰嗦|别碰我|别理我|才不要|少管我", Emotion.SHY, 0.80),
    # anxious
    (r"担心|害怕|万一|怎么办|worried|anxious|scared|nervous|紧张|不安|别吓我|好怕|恐惧|panic|吓死我了", Emotion.ANXIOUS, 0.80),
]

_QUICK_STYLE_MAP = {
    Emotion.HAPPY: "得意、带一点傲娇，心情很好 / smug, tsundere but in good mood",
    Emotion.SAD: "嘴硬但脆弱感上升 / tough front but slightly vulnerable",
    Emotion.ANGRY: "尖锐、强势、语气强硬 / sharp, aggressive tone",
    Emotion.SURPRISED: "逞强掩饰、嘴上说不稀奇但明显在意 / pretending it's no big deal",
    Emotion.SHY: "逞强掩饰、越害羞越嘴硬 / overcompensating, defensive",
    Emotion.ANXIOUS: "别扭的关心、用强势语气掩盖担忧 / awkwardly caring, masking worry",
    Emotion.NEUTRAL: "傲娇基调、平静但带一丝高冷 / default tsundere, calm with aloofness",
}


def quick_emotion(figure_id: str, text: str) -> EmotionResult:
    """本地关键词情绪分类，毫秒级返回，不依赖任何 API。

    用于在等待千问情绪 API 时快速启动 LLM 流式生成。
    """
    _text = text.strip()
    best_emotion = Emotion.NEUTRAL
    best_conf = 0.0

    for pattern, emotion, base_conf in _QUICK_EMOTION_RULES:
        if re.search(pattern, _text):
            if base_conf > best_conf:
                best_emotion = emotion
                best_conf = base_conf

    role_style = _QUICK_STYLE_MAP.get(best_emotion, _QUICK_STYLE_MAP[Emotion.NEUTRAL])
    result = EmotionResult(
        figure_id=figure_id,
        emotion=best_emotion,
        confidence=round(best_conf, 2),
        source_text=text,
        role_style=role_style,
    )
    logger.debug(
        f"[QuickEmotion] {text!r} -> {best_emotion.value} ({best_conf:.2f})"
    )
    return result


async def detect_emotion(figure_id: str, text: str) -> EmotionResult:
    if not settings.QWEN_API_KEY:
        # mock fallback（未配置 API key 时）
        logger.warning("[EmotionService] QWEN_API_KEY not set, using neutral fallback")
        return EmotionResult(figure_id=figure_id, emotion=Emotion.NEUTRAL, confidence=0.5, source_text=text)

    try:
        data = await qwen_emotion.call_qwen_emotion(text)
        emotion = Emotion(data["emotion"])
        confidence = data["confidence"]
        role_style = data.get("role_style", "")
    except Exception as e:
        logger.error(f"[EmotionService] Qwen call failed: {e}, fallback to neutral")
        emotion, confidence, role_style = Emotion.NEUTRAL, 0.0, ""

    result = EmotionResult(
        figure_id=figure_id, emotion=emotion, confidence=confidence,
        source_text=text, role_style=role_style,
    )
    logger.info(f"[EmotionService] {text!r} -> {emotion} ({confidence:.2f}) style_triggered={bool(role_style)}")
    return result
