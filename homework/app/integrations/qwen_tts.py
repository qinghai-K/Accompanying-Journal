"""
Qwen TTS integration（qwen3-tts / qwen3-tts-flash）

接口：dashscope.audio.qwen_tts.SpeechSynthesizer.call()（官方 SDK）
注意：该接口忽略 format 参数，固定返回 WAV（RIFF）格式
响应：response.output.audio["url"]（OSS 链接，需下载）
"""
import asyncio
import base64
import hashlib
import struct
import time
from pathlib import Path
import httpx
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from loguru import logger
from app.config import settings

_AUDIO_DIR = Path("data/audio")
_AUDIO_DIR.mkdir(parents=True, exist_ok=True)


def _detect_format(audio_bytes: bytes) -> str:
    if audio_bytes[:4] == b"RIFF":
        return "wav"
    if audio_bytes[:3] == b"ID3" or audio_bytes[:2] == b"\xff\xfb":
        return "mp3"
    if audio_bytes[:4] == b"fLaC":
        return "flac"
    if audio_bytes[:4] == b"OggS":
        return "ogg"
    return "bin"


def _duration_ms(audio_bytes: bytes, detected_fmt: str) -> int:
    if detected_fmt == "wav":
        try:
            sample_rate = struct.unpack_from("<I", audio_bytes, 24)[0]
            channels = struct.unpack_from("<H", audio_bytes, 22)[0]
            bits = struct.unpack_from("<H", audio_bytes, 34)[0]
            data_size = min(struct.unpack_from("<I", audio_bytes, 40)[0], len(audio_bytes) - 44)
            return max(1, int(data_size / (sample_rate * channels * (bits // 8)) * 1000))
        except Exception:
            pass
    return max(1, int(len(audio_bytes) / 16))  # fallback: ~16 bytes/ms


def _save_audio(audio_bytes: bytes, text: str) -> tuple[str, str]:
    detected = _detect_format(audio_bytes)
    if detected == "bin":
        logger.warning("[QwenTTS] unknown audio header, saving as .bin")
    path = _AUDIO_DIR / (hashlib.md5(text.encode()).hexdigest()[:12] + f".{detected}")
    path.write_bytes(audio_bytes)
    return str(path), detected


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=4),
    retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),
    reraise=True,
)
async def synthesize(text: str) -> dict:
    """
    TTS 合成入口。返回 {"audio_path": str, "duration_ms": int, "format": str}
    """
    import dashscope

    model = settings.QWEN_TTS_MODEL
    voice = settings.QWEN_TTS_VOICE
    logger.debug(f"[QwenTTS] request | model={model!r} voice={voice!r} text_len={len(text)}")

    t0 = time.monotonic()
    response = await asyncio.to_thread(
        lambda: dashscope.audio.qwen_tts.SpeechSynthesizer.call(
            model=model,
            api_key=settings.QWEN_API_KEY,
            text=text,
            voice=voice,
        )
    )
    elapsed = int((time.monotonic() - t0) * 1000)

    if response.status_code != 200:
        logger.error(f"[QwenTTS] error {response.status_code} | {response.message}")
        raise RuntimeError(f"qwen3-tts failed: {response.status_code} {response.message}")

    audio_info = response.output.audio
    audio_b64 = audio_info.get("data", "")
    audio_url = audio_info.get("url", "")

    if audio_b64:
        audio_bytes = base64.b64decode(audio_b64)
    elif audio_url:
        logger.debug(f"[QwenTTS] downloading from OSS (id={audio_info.get('id')})")
        async with httpx.AsyncClient(timeout=30.0) as client:
            dl = await client.get(audio_url)
            dl.raise_for_status()
            audio_bytes = dl.content
    else:
        raise RuntimeError("qwen3-tts: no audio data or url in response")

    if not audio_bytes:
        raise RuntimeError("qwen3-tts: downloaded audio is empty")

    audio_path, detected_fmt = _save_audio(audio_bytes, text)
    duration_ms = _duration_ms(audio_bytes, detected_fmt)

    # 额外落盘（TTS_SAVE_AUDIO=true）
    if settings.TTS_SAVE_AUDIO:
        from pathlib import Path as _Path
        out_dir = _Path(settings.TTS_OUTPUT_DIR)
        out_dir.mkdir(parents=True, exist_ok=True)
        ts = time.strftime("%Y%m%d_%H%M%S")
        save_path = out_dir / f"{ts}_{settings.ACTIVE_CHARACTER}_{settings.QWEN_TTS_MODEL}.{detected_fmt}"
        save_path.write_bytes(audio_bytes)
        logger.info(f"[QwenTTS] saved to {save_path}")

    logger.info(
        f"[QwenTTS] SUCCESS | format={detected_fmt!r} "
        f"path={audio_path} size={len(audio_bytes)}B duration={duration_ms}ms elapsed={elapsed}ms"
    )
    return {"audio_path": audio_path, "duration_ms": duration_ms, "format": detected_fmt}
