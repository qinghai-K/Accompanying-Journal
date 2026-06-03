"""Qwen 情绪识别集成模块（Asuka 角色版）

该模块使用 Qwen 模型的 OpenAI 兼容接口来分析用户输入的情绪，
特别针对傲娇角色（Asuka）的对话情绪进行分析。
"""
import json
import httpx
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from loguru import logger
from app.config import settings

# 有效的情绪标签集合
_VALID_EMOTIONS = {"neutral", "happy", "sad", "angry", "surprised", "shy", "anxious"}

# Asuka 角色的情绪风格映射（中英双语）
_ASUKA_STYLE_MAP = {
    "happy":     "得意、带一点傲娇，嘴上不承认但心情很好 / smug, a touch of tsundere, in a good mood but won't admit it",
    "angry":     "尖锐、强势、攻击性增强，语气强硬 / sharp, aggressive, domineering tone",
    "sad":       "嘴硬但脆弱感上升，不愿承认难过 / tough front but vulnerability showing, refuses to admit sadness",
    "shy":       "逞强掩饰，越害羞越嘴硬 / overcompensating, the more embarrassed the more defensive",
    "surprised": "逞强掩饰，嘴上说不稀奇但明显在意 / pretending it's no big deal but clearly intrigued",
    "anxious":   "别扭的关心，用强势语气掩盖担忧 / awkwardly caring, masking worry with a bossy tone",
    "neutral":   "傲娇基调，平静但带一丝高冷 / default tsundere mode, calm with a hint of aloofness",
}

# 系统提示词，指导模型进行情绪分析（中英双语）
_SYSTEM_PROMPT = """\
You are an emotion analysis assistant specializing in tsundere character dialogue.
Analyze the user's input (Chinese or English) and determine the speaker's emotional state.

Rules:
1. Choose ONE label from: neutral, happy, sad, angry, surprised, shy, anxious
2. MUST output valid JSON only, no extra text
3. Format: {"emotion": "<label>", "confidence": <0.0-1.0>}

Note: Tsundere characters often use sarcasm, denial, and bravado to hide true feelings. Read between the lines.

Examples:
Input: 今天真的好开心啊！
Output: {"emotion": "happy", "confidence": 0.95}

Input: I'm totally fine, don't worry about me!
Output: {"emotion": "sad", "confidence": 0.82}

Input: 才、才不是因为你才来的！
Output: {"emotion": "shy", "confidence": 0.88}
"""

# 情绪分析 API URL（动态拼接，跟随 settings.QWEN_BASE_URL 变更）
def _get_emotion_url() -> str:
    return f"{settings.QWEN_BASE_URL}/chat/completions"


@retry(
    stop=stop_after_attempt(3),  # 最多重试 3 次
    wait=wait_exponential(multiplier=1, min=1, max=4),  # 指数退避等待
    retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),  # 只对超时和网络错误重试
    reraise=True,  # 重试失败后重新抛出异常
)
async def call_qwen_emotion(text: str) -> dict:
    """调用 Qwen 模型进行情绪分析
    
    Args:
        text: 要分析的文本
    
    Returns:
        包含情绪、置信度和角色风格的字典：{"emotion": str, "confidence": float, "role_style": str}
    
    Raises:
        当 API 调用失败时抛出异常
    """
    model = settings.QWEN_EMOTION_MODEL
    emotion_url = _get_emotion_url()
    logger.debug(f"[QwenEmotion] url={emotion_url} model={model!r} text={text!r}")

    # 构建请求 payload
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": text},
        ],
        "temperature": 0.1,  # 低温度，使输出更确定
        "max_tokens": 64,  # 限制输出长度
        "enable_thinking": False,  # 禁用思考过程
    }
    
    # 构建请求头
    headers = {
        "Authorization": f"Bearer {settings.QWEN_API_KEY}",  # API 密钥
        "Content-Type": "application/json",  # 内容类型
    }

    # 发送请求
    async with httpx.AsyncClient(timeout=settings.API_TIMEOUT) as client:
        resp = await client.post(emotion_url, json=payload, headers=headers)

    # 处理响应
    if resp.status_code != 200:
        logger.error(
            f"[QwenEmotion] HTTP {resp.status_code} | url={emotion_url} "
            f"model={model} body={resp.text!r}"
        )
        resp.raise_for_status()

    # 解析响应
    raw = resp.json()["choices"][0]["message"]["content"].strip()
    logger.debug(f"[QwenEmotion] raw response: {raw!r}")

    # 提取 JSON 部分
    start, end = raw.find("{"), raw.rfind("}") + 1
    if start == -1 or end == 0:
        raise ValueError(f"No JSON found in response: {raw!r}")
    result = json.loads(raw[start:end])

    # 验证情绪标签
    emotion = result.get("emotion", "neutral").lower()
    if emotion not in _VALID_EMOTIONS:
        logger.warning(f"[QwenEmotion] unknown emotion {emotion!r}, fallback to neutral")
        emotion = "neutral"

    # 获取角色风格
    role_style = _ASUKA_STYLE_MAP.get(emotion, _ASUKA_STYLE_MAP["neutral"])
    
    return {"emotion": emotion, "confidence": float(result.get("confidence", 0.8)), "role_style": role_style}
