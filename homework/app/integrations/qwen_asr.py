"""
Qwen ASR integration。

调用方式：dashscope.MultiModalConversation.call()
模型：qwen3-asr-flash（由 settings.QWEN_ASR_MODEL 控制）
输入：本地音频文件路径，base64 编码后作为 data URI 传入
输出：{"text": str, "language": str | None, "duration_s": int | None, "usage": dict}
"""
import asyncio
import base64
from pathlib import Path
import time
import dashscope
from loguru import logger
from app.config import settings

_ASR_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1"

_MIME = {
    "mp3": "audio/mpeg",
    "wav": "audio/wav",
    "ogg": "audio/ogg",
    "flac": "audio/flac",
    "m4a": "audio/mp4",
}


def _mime_for(path: Path) -> str:
    return _MIME.get(path.suffix.lstrip(".").lower(), "audio/mpeg")


def _sync_recognize(file_path: Path) -> dict:
    size = file_path.stat().st_size
    mime = _mime_for(file_path)

    if size == 0:
        raise ValueError(f"Audio file is empty: {file_path}")

    data_uri = f"data:{mime};base64," + base64.b64encode(file_path.read_bytes()).decode()
    messages = [{"role": "user", "content": [{"audio": data_uri}]}]

    t0 = time.monotonic()
    response = dashscope.MultiModalConversation.call(
        api_key=settings.QWEN_API_KEY,
        model=settings.QWEN_ASR_MODEL,
        messages=messages,
        result_format="message",
        asr_options={"enable_itn": settings.QWEN_ASR_ENABLE_ITN},
    )
    elapsed = int((time.monotonic() - t0) * 1000)

    if response.status_code != 200:
        raise RuntimeError(
            f"qwen3-asr failed: HTTP {response.status_code} | {response.message}"
        )

    choices = response.output.choices
    if not choices:
        raise RuntimeError("qwen3-asr: response has no choices")

    content = choices[0].message.content
    if not content or not content[0].get("text"):
        raise RuntimeError("qwen3-asr: recognized text is empty")

    text = content[0]["text"]
    annotations = choices[0].message.get("annotations") or []
    language = next((a.get("language") for a in annotations if a.get("type") == "audio_info"), None)
    usage = dict(response.usage) if response.usage else {}
    duration_s = usage.get("seconds")

    logger.info(
        f"[QwenASR] SUCCESS | text={text!r} language={language} "
        f"duration_s={duration_s} elapsed={elapsed}ms"
    )
    return {"text": text, "language": language, "duration_s": duration_s, "usage": usage}


async def recognize(file_path: str | Path) -> dict:
    """
    异步入口：本地音频文件 → 识别文本。
    返回 {"text": str, "language": str|None, "duration_s": int|None, "usage": dict}
    """
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"Audio file not found: {path}")

    return await asyncio.to_thread(_sync_recognize, path)
