"""
豆包 LLM 对话 integration。
- call_doubao_chat: 非流式，返回结构化 JSON（保留兼容）
- stream_doubao_chat: 流式，逐 token yield 文本片段
"""
import json
from collections.abc import AsyncGenerator
import httpx
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from loguru import logger
from app.config import settings

_VALID_EMOTIONS = {"neutral", "happy", "sad", "angry", "surprised", "shy", "anxious"}

import re as _re
_CJK_RE = _re.compile(r'[一-鿿]')

def _has_cjk(s: str) -> bool:
    return bool(_CJK_RE.search(s))

_SYSTEM_PROMPT_TEMPLATE = """\
You are a desktop AI figure named "{name}".
Reply in the SAME language the user uses (Chinese → Chinese, English → English). Do NOT mix languages unless the user does.

Persona: {persona}
Speaking style: {style}
Current emotional tone: {role_style}

Rules:
1. Adjust warmth and care based on user emotion ({user_emotion})
2. Strictly follow "current emotional tone" for this reply's tone
3. Keep reply short and natural, under 60 chars (~30 words for English)
4. MUST output valid JSON only, no extra text
5. Format: {{"reply": "<reply text>", "role_emotion": "<your emotion label>", "style": "<style description>"}}
6. role_emotion must be one of: neutral, happy, sad, angry, surprised, shy, anxious

{long_term_block}{context_block}"""

_STREAM_SYSTEM_PROMPT_TEMPLATE = """\
You are a desktop AI figure named "{name}".
Reply in the SAME language the user uses (Chinese → Chinese, English → English). Do NOT mix languages unless the user does.

Persona: {persona}
Speaking style: {style}
Current emotional tone: {role_style}

Rules:
1. Prioritize responding to what the user just said — do NOT proactively bring up or continue past topics
2. User emotion ({user_emotion}) is the most important signal — if the user expresses feelings (tired, upset, happy, etc.), respond to the emotion first, don't dig up old topics
3. Only reference previous conversation if the current input clearly continues the last topic
4. Output plain natural language reply, under 60 chars (~30 words for English), do NOT output JSON
5. Keep it conversational and matching the character style

{context_block}{long_term_block}"""


def _build_system_prompt(
    name: str,
    persona: str,
    style: str,
    user_emotion: str,
    context: list[dict] | None,
    long_term_summary: str = "",
    stream: bool = False,
    role_style: str = "",
    memory_cleared: bool = False,
) -> str:
    template = _STREAM_SYSTEM_PROMPT_TEMPLATE if stream else _SYSTEM_PROMPT_TEMPLATE
    long_term_block = ""
    if long_term_summary and not memory_cleared:
        long_term_block = f"(For reference only, do NOT bring up unless user explicitly asks) User background: {long_term_summary}\n"
    context_block = ""
    if context:
        # 保留最近 6 条（约 3 轮对话），超出部分截断，避免 context 过长导致 token 浪费
        recent = context[-6:]
        lines = [f"{turn['role']}: {turn['content']}" for turn in recent]
        context_block = "Recent conversation:\n" + "\n".join(lines) + "\n"
    return template.format(
        name=name,
        persona=persona,
        style=style,
        user_emotion=user_emotion,
        role_style=role_style or style,
        long_term_block=long_term_block,
        context_block=context_block,
    )


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=4),
    retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),
    reraise=True,
)
async def call_doubao_chat(
    figure_id: str,
    text: str,
    user_emotion: str,
    context: list[dict] | None = None,
    long_term_summary: str = "",
    role_style: str = "",
) -> dict:
    """非流式调用，返回 {"reply", "role_emotion", "style"}"""
    from app.services.role_data_service import get_role_text_fields
    role_text = await get_role_text_fields(figure_id)
    system_prompt = _build_system_prompt(
        name=role_text["name"],
        persona=role_text["persona"],
        style=role_text["style"],
        user_emotion=user_emotion,
        context=context,
        long_term_summary=long_term_summary,
        stream=False,
        role_style=role_style,
    )
    payload = {
        "model": settings.DOUBAO_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": text},
        ],
        "temperature": 0.7,
        "max_tokens": 150,
    }
    headers = {"Authorization": f"Bearer {settings.DOUBAO_API_KEY}", "Content-Type": "application/json"}
    timeout = httpx.Timeout(connect=10, read=settings.API_TIMEOUT, write=10, pool=10)
    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(settings.DOUBAO_BASE_URL + "/chat/completions", json=payload, headers=headers)
        resp.raise_for_status()

    raw = resp.json()["choices"][0]["message"]["content"].strip()
    logger.debug(f"[DoubaoLLM] raw response: {raw!r}")

    start, end = raw.find("{"), raw.rfind("}") + 1
    if start == -1 or end == 0:
        raise ValueError(f"No JSON found in Doubao response: {raw!r}")
    result = json.loads(raw[start:end])

    role_emotion = result.get("role_emotion", "neutral").lower()
    if role_emotion not in _VALID_EMOTIONS:
        role_emotion = "neutral"

    return {
        "reply": str(result.get("reply", "嗯嗯。")),
        "role_emotion": role_emotion,
        "style": str(result.get("style", "")),
    }


async def stream_doubao_chat(
    figure_id: str,
    text: str,
    user_emotion: str,
    context: list[dict] | None = None,
    long_term_summary: str = "",
    role_style: str = "",
    memory_cleared: bool = False,
) -> AsyncGenerator[str, None]:
    """
    流式调用，逐 token yield 文本片段。
    无 API key 时 yield mock 文本。
    """
    if not settings.DOUBAO_API_KEY:
        if settings.DEEPSEEK_API_KEY:
            from app.integrations.deepseek_llm import stream_deepseek_chat
            async for token in stream_deepseek_chat(
                figure_id, text, user_emotion, context, long_term_summary, role_style, memory_cleared
            ):
                yield token
            return
        if settings.QWEN_API_KEY:
            from app.integrations.qwen_llm import stream_qwen_chat
            async for token in stream_qwen_chat(
                figure_id, text, user_emotion, context, long_term_summary, role_style, memory_cleared
            ):
                yield token
            return
        if _has_cjk(text):
            mock = "好的，我听到你说的了～让我想想哦。其实这件事挺有意思的呢！"
        else:
            mock = "Got it, I hear you~ Let me think. Actually, that's pretty interesting!"
        for ch in mock:
            yield ch
        return

    from app.services.role_data_service import get_role_text_fields
    role_text = await get_role_text_fields(figure_id)
    system_prompt = _build_system_prompt(
        name=role_text["name"],
        persona=role_text["persona"],
        style=role_text["style"],
        user_emotion=user_emotion,
        context=context,
        long_term_summary=long_term_summary,
        stream=True,
        role_style=role_style,
        memory_cleared=memory_cleared,
    )
    payload = {
        "model": settings.DOUBAO_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": text},
        ],
        "temperature": 0.7,
        "max_tokens": 150,
        "stream": True,
    }
    headers = {"Authorization": f"Bearer {settings.DOUBAO_API_KEY}", "Content-Type": "application/json"}

    logger.debug(f"[DoubaoLLM] stream request | model={settings.DOUBAO_MODEL} emotion={user_emotion}")
    async with httpx.AsyncClient(timeout=httpx.Timeout(connect=10, read=60, write=10, pool=10)) as client:
        async with client.stream("POST", settings.DOUBAO_BASE_URL + "/chat/completions",
                                 json=payload, headers=headers) as resp:
            resp.raise_for_status()
            token_count = 0
            async for line in resp.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                try:
                    chunk = json.loads(data)
                    delta = chunk["choices"][0]["delta"].get("content", "")
                    if delta:
                        token_count += 1
                        logger.debug(f"[DoubaoLLM] token[{token_count}]: {delta!r}")
                        yield delta
                except Exception as e:
                    logger.debug(f"[DoubaoLLM] chunk parse skip: {e} | raw={data!r}")
                    continue
    logger.debug(f"[DoubaoLLM] stream done | tokens={token_count}")
