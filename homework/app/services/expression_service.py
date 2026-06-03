from app.models.enums import Emotion, Expression
from app.models.schemas import ExpressionState
from loguru import logger

_EMOTION_TO_EXPRESSION = {
    Emotion.HAPPY:     Expression.SPEAKING_HAPPY,   # 得意傲娇
    Emotion.SAD:       Expression.WORRIED,           # 嘴硬但脆弱
    Emotion.ANGRY:     Expression.FROWN,             # 尖锐强势
    Emotion.SURPRISED: Expression.WIDE_EYES,         # 逞强掩饰
    Emotion.SHY:       Expression.BLUSH,             # 逞强掩饰
    Emotion.ANXIOUS:   Expression.WORRIED,           # 别扭关心
    Emotion.NEUTRAL:   Expression.NEUTRAL,
}


async def get_expression(figure_id: str, emotion: Emotion) -> ExpressionState:
    expression = _EMOTION_TO_EXPRESSION.get(emotion, Expression.NEUTRAL)
    result = ExpressionState(figure_id=figure_id, expression=expression, emotion=emotion)
    logger.info(f"[ExpressionService] emotion={emotion} -> expression={expression}")
    return result
