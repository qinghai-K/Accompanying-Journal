"""
Qwen TTS VC Realtime integration（qwen3-tts-vc-realtime）

流程：
  connect → update_session(voice=voice_id, mode='server_commit')
  → append_text(text) → finish()
  → 收集 response.audio.delta 中的 base64 PCM 块
  → 等待 session.finished → 拼接 PCM → 包装为 WAV → 返回 dict

返回 {"audio_path": str, "duration_ms": int, "format": str}
"""
import asyncio
import base64
import hashlib
import struct
import threading
import time
from pathlib import Path
from loguru import logger
from app.config import settings

_AUDIO_DIR = Path("data/audio")
_AUDIO_DIR.mkdir(parents=True, exist_ok=True)


def _pcm_to_wav(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1, bits: int = 16) -> bytes:
    data_size = len(pcm_bytes)
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF", 36 + data_size, b"WAVE",
        b"fmt ", 16, 1, channels, sample_rate,
        sample_rate * channels * bits // 8,
        channels * bits // 8, bits,
        b"data", data_size,
    )
    return header + pcm_bytes


def _duration_ms(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1, bits: int = 16) -> int:
    return max(1, int(len(pcm_bytes) / (sample_rate * channels * bits // 8) * 1000))


async def synthesize(text: str, voice_id: str) -> dict:
    from dashscope.audio.qwen_tts_realtime import QwenTtsRealtime, QwenTtsRealtimeCallback, AudioFormat
    import dashscope

    dashscope.api_key = settings.QWEN_API_KEY

    audio_chunks: list[bytes] = []
    done_event = threading.Event()
    error_holder: list[str] = []
    first_chunk_ms: list[float] = []
    t0 = time.monotonic()

    class _Cb(QwenTtsRealtimeCallback):
        def on_open(self):
            logger.debug("[TTS-VC] WebSocket opened")

        def on_close(self, code, msg):
            logger.debug(f"[TTS-VC] WebSocket closed | code={code}")
            done_event.set()

        def on_event(self, message: dict):
            t = message.get("type", "")
            if t == "response.audio.delta":
                chunk = base64.b64decode(message.get("delta", ""))
                if chunk:
                    if not first_chunk_ms:
                        first_chunk_ms.append((time.monotonic() - t0) * 1000)
                    audio_chunks.append(chunk)
            elif t == "session.finished":
                done_event.set()
            elif t == "error":
                err = message.get("error", {})
                error_holder.append(err.get("message", str(message)))
                done_event.set()

    cb = _Cb()
    tts = QwenTtsRealtime(
        model=settings.QWEN_TTS_VC_MODEL,
        url=settings.QWEN_TTS_VC_WS_URL,
        callback=cb,
    )

    logger.info(f"[TTS] request started | provider=qwen_vc_realtime | character={settings.ACTIVE_CHARACTER} | model={settings.QWEN_TTS_VC_MODEL}")

    def _run():
        tts.connect()
        tts.update_session(
            voice=voice_id,
            response_format=AudioFormat.PCM_24000HZ_MONO_16BIT,
            mode="server_commit",
        )
        tts.append_text(text)
        tts.finish()
        done_event.wait(timeout=30)
        try:
            tts.close()
        except Exception:
            pass

    await asyncio.to_thread(_run)

    elapsed = int((time.monotonic() - t0) * 1000)

    if error_holder:
        raise RuntimeError(f"qwen3-tts-vc-realtime failed: {error_holder[0]}")
    if not audio_chunks:
        raise RuntimeError("qwen3-tts-vc-realtime: no audio received")

    pcm = b"".join(audio_chunks)
    audio_bytes = _pcm_to_wav(pcm)
    duration_ms = _duration_ms(pcm)

    _AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    path = _AUDIO_DIR / (hashlib.md5(text.encode()).hexdigest()[:12] + ".wav")
    path.write_bytes(audio_bytes)

    fc = int(first_chunk_ms[0]) if first_chunk_ms else -1
    logger.info(f"[TTS] first audio chunk received | ms={fc}")

    if settings.TTS_SAVE_AUDIO:
        out_dir = Path(settings.TTS_OUTPUT_DIR)
        out_dir.mkdir(parents=True, exist_ok=True)
        ts = time.strftime("%Y%m%d_%H%M%S")
        save_path = out_dir / f"{ts}_{settings.ACTIVE_CHARACTER}_{settings.QWEN_TTS_VC_MODEL}.wav"
        save_path.write_bytes(audio_bytes)
        logger.info(f"[TTS] audio saved | path={save_path}")

    logger.info(f"[TTS] completed | chunks={len(audio_chunks)} | bytes={len(audio_bytes)} | total_ms={elapsed} | duration={duration_ms}ms")
    return {"audio_path": str(path), "duration_ms": duration_ms, "format": "wav"}
