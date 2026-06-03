import traceback
from loguru import logger
from app.config import settings


async def recognize_file(file_path: str) -> str | None:
    """
    识别本地音频文件，返回识别文本。
    无 API key 或识别失败时返回 None（不抛异常，由调用方决定如何处理）。
    """
    if not settings.QWEN_API_KEY:
        logger.warning("[AsrService] QWEN_API_KEY not set, skipping ASR")
        return None

    try:
        from app.integrations.qwen_asr import recognize
        result = await recognize(file_path)
        return result["text"]
    except Exception as e:
        logger.error(f"[AsrService] recognize failed: {e}\n{traceback.format_exc()}")
        return None
