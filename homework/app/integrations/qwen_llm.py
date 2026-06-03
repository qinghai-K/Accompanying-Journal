"""
Qwen 流式对话（OpenAI 兼容接口）。
当未配置豆包 DOUBAO_API_KEY 时，由 doubao_llm.stream_doubao_chat 自动回退到此模块。
"""
import json
from collections.abc import AsyncGenerator

import httpx
from loguru import logger

from app.config import settings
from app.integrations.doubao_llm import _build_system_prompt


async def stream_qwen_chat(
    figure_id: str,
    text: str,
    user_emotion: str,
    context: list[dict] | None = None,
    long_term_summary: str = "",
    role_style: str = "",
    memory_cleared: bool = False,
) -> AsyncGenerator[str, None]:
    """流式调用 Qwen chat/completions（与豆包流式接口行为一致）。"""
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
        "model": settings.QWEN_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": text},
        ],
        "temperature": 0.7,
        "max_tokens": 256,
        "stream": True,
    }
    headers = {
        "Authorization": f"Bearer {settings.QWEN_API_KEY}",
        "Content-Type": "application/json",
    }
    url = f"{settings.QWEN_BASE_URL.rstrip('/')}/chat/completions"
    logger.info(f"[QwenLLM] stream | model={settings.QWEN_MODEL}")

    token_count = 0
    async with httpx.AsyncClient(timeout=httpx.Timeout(connect=10, read=60, write=10, pool=10)) as client:
        async with client.stream("POST", url, json=payload, headers=headers) as resp:
            resp.raise_for_status()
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
                        yield delta
                except Exception as e:
                    logger.debug(f"[QwenLLM] chunk skip: {e} | raw={data!r}")
    logger.debug(f"[QwenLLM] stream done | tokens={token_count}")
