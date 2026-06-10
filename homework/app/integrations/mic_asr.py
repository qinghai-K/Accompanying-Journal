"""
麦克风实时 ASR。

架构：
  pyaudio 麦克风采集（主线程循环）
    → append_audio() → OmniRealtimeConversation（WebSocket 流式，北京地域）
    → on_event callback → 句子结束时放入 asyncio.Queue
    → MicService 异步消费 → Orchestrator

使用 OmniRealtimeConversation（而非 Recognition），因为 qwen3-asr-flash-realtime
属于北京地域部署模型，只能通过 Omni Realtime WebSocket API 访问。
"""
import asyncio
import base64
import threading
import pyaudio
from dashscope.audio.qwen_omni import OmniRealtimeCallback, OmniRealtimeConversation, MultiModality
from dashscope.audio.qwen_omni.omni_realtime import TranscriptionParams
from loguru import logger
from app.config import settings

_FORMAT = pyaudio.paInt16
_BYTES_PER_SAMPLE = 2  # 16-bit

# 不可恢复错误关键词（服务端返回这些时不重试）
_FATAL_KEYWORDS = ("model not found", "auth", "invalid api key", "unauthorized",
                   "region", "endpoint", "invalid parameter", "forbidden")


def _is_fatal(msg: str) -> bool:
    low = msg.lower()
    return any(k in low for k in _FATAL_KEYWORDS)


class _Callback(OmniRealtimeCallback):
    """将 Omni Realtime 回调桥接到 asyncio.Queue。"""

    def __init__(self, loop: asyncio.AbstractEventLoop, queue: asyncio.Queue):
        self._loop = loop
        self._queue = queue
        self.fatal_event = threading.Event()
        self._partial = ""
        self.final_event = threading.Event()
        self.final_text = ""

    def on_open(self):
        logger.info("[MicASR] WebSocket opened")

    def on_close(self, code, msg):
        logger.debug(f"[MicASR] WebSocket closed | code={code}")

    def on_event(self, message: dict):
        event_type = message.get("type", "")

        if event_type == "conversation.item.input_audio_transcription.completed":
            text = (message.get("transcript") or "").strip()
            if text:
                logger.info(f"[MicASR] final: {text!r}")
                self.final_text = text
                self.final_event.set()
            self._partial = ""

        elif event_type == "conversation.item.input_audio_transcription.text":
            text = (message.get("stash") or "").strip()
            if text and text != self._partial:
                self._partial = text
                logger.debug(f"[MicASR] partial: {text!r}")

        elif event_type == "error":
            err = message.get("error", {})
            msg_str = err.get("message", str(message))
            if _is_fatal(msg_str):
                logger.error(f"[MicASR] recognition failed: {msg_str}")
                logger.error("[MicASR] fatal error, stopping microphone ASR")
                self.fatal_event.set()
            else:
                logger.error(f"[MicASR] error: {msg_str}")


class MicASR:
    """
    麦克风采集 + 实时 ASR。

    用法：
        mic = MicASR(loop, queue)
        mic.start()
        mic.stop()    # 阻塞直到线程退出
    """

    def __init__(self, loop: asyncio.AbstractEventLoop, queue: asyncio.Queue,
                 on_speech_detected=None):
        self._loop = loop
        self._queue = queue
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._on_speech_detected = on_speech_detected  # callable, called from thread

    @property
    def is_fatal(self) -> bool:
        """外部可查询是否已进入不可恢复错误状态。"""
        return self._stop_event.is_set()

    def start(self):
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()
        logger.info(
            f"[MicASR] started | model={settings.QWEN_ASR_MODEL} "
            f"rate={settings.MIC_SAMPLE_RATE} chunk_ms={settings.MIC_CHUNK_MS}"
        )

    def stop(self):
        self._stop_event.set()
        if self._thread:
            self._thread.join(timeout=5)

    def _run(self):
        chunk_samples = settings.MIC_SAMPLE_RATE * settings.MIC_CHUNK_MS // 1000

        try:
            pa = pyaudio.PyAudio()
            stream = pa.open(
                format=_FORMAT,
                channels=settings.MIC_CHANNELS,
                rate=settings.MIC_SAMPLE_RATE,
                input=True,
                frames_per_buffer=chunk_samples,
            )
        except Exception as e:
            logger.error(f"[MicASR] failed to open microphone: {e}")
            self._stop_event.set()
            return

        logger.info("[MicASR] microphone open, listening...")

        try:
            while not self._stop_event.is_set():
                try:
                    self._record_one_turn(stream, chunk_samples)
                except Exception as e:
                    logger.error(f"[MicASR] error in recording turn: {e}")
                    # 遇到非 fatal 异常时短暂等待，避免 PyAudio 底层错误导致 CPU 空转
                    import time
                    time.sleep(0.5)
        finally:
            stream.stop_stream()
            stream.close()
            pa.terminate()
            logger.info("[MicASR] microphone closed")

    def _record_one_turn(self, stream, chunk_samples: int):
        """等待语音 → 建立 WebSocket → 流式发送 → 等待静音结束。"""
        # 使用 VOICE_SILENCE_TIMEOUT_MS 作为话轮内静音超时
        silence_ms = settings.VOICE_SILENCE_TIMEOUT_MS if settings.MIC_AUTO_STOP_ON_SILENCE else settings.VAD_SILENCE_MS
        silence_threshold_chunks = silence_ms // settings.MIC_CHUNK_MS
        min_speech_chunks = settings.VAD_MIN_SPEECH_MS // settings.MIC_CHUNK_MS
        max_chunks = settings.MAX_RECORD_MS // settings.MIC_CHUNK_MS

        # 等待语音触发
        logger.debug("[MicASR] waiting for speech...")
        while not self._stop_event.is_set():
            data = stream.read(chunk_samples, exception_on_overflow=False)
            if _is_speech(data):
                break
        if self._stop_event.is_set():
            return

        logger.info("[MicASR] speech detected, starting recognition")
        if self._on_speech_detected:
            try:
                self._on_speech_detected()
            except Exception:
                pass

        cb = _Callback(self._loop, self._queue)
        conv = OmniRealtimeConversation(
            model=settings.QWEN_ASR_MODEL,
            url=settings.QWEN_ASR_WS_URL,
            api_key=settings.QWEN_API_KEY,
            callback=cb,
        )

        conv.connect()

        if cb.fatal_event.is_set():
            self._stop_event.set()
            return

        conv.update_session(
            output_modalities=[MultiModality.TEXT],
            enable_input_audio_transcription=True,
            transcription_params=TranscriptionParams(
                language=settings.ASR_LANGUAGE or None,
                sample_rate=settings.MIC_SAMPLE_RATE,
                input_audio_format="pcm",
            ),
        )

        # 发送触发帧
        conv.append_audio(base64.b64encode(data).decode())
        audio_chunks = [data]

        silence_count = 0
        speech_count = 1
        chunk_count = 1

        while (not self._stop_event.is_set()
               and not cb.fatal_event.is_set()
               and chunk_count < max_chunks):
            data = stream.read(chunk_samples, exception_on_overflow=False)
            conv.append_audio(base64.b64encode(data).decode())
            audio_chunks.append(data)
            chunk_count += 1

            if _is_speech(data):
                speech_count += 1
                silence_count = 0
            else:
                silence_count += 1
                if silence_count >= silence_threshold_chunks:
                    logger.debug(f"[MicASR] silence detected ({speech_count} speech chunks)")
                    break

        if cb.fatal_event.is_set():
            self._stop_event.set()

        try:
            conv.end_session()
        except Exception:
            pass
        try:
            conv.close()
        except Exception:
            pass

        if speech_count < min_speech_chunks:
            logger.debug(f"[MicASR] too short ({speech_count} chunks), discarded")
            return

        cb.final_event.wait(timeout=2.0)
        text = (cb.final_text or "").strip()
        if not text:
            return

        pcm = b"".join(audio_chunks)
        duration_ms = int(len(pcm) / (settings.MIC_SAMPLE_RATE * _BYTES_PER_SAMPLE) * 1000)
        try:
            from app.services.speaker_service import compute_embedding
            embedding = compute_embedding(pcm, settings.MIC_SAMPLE_RATE)
        except Exception:
            embedding = None

        payload = {"text": text, "duration_ms": duration_ms, "speaker_embedding": embedding}
        asyncio.run_coroutine_threadsafe(self._queue.put(payload), self._loop)


def _is_speech(data: bytes, threshold: int | None = None) -> bool:
    """简单能量 VAD：RMS 超过阈值视为有语音。"""
    if threshold is None:
        threshold = settings.VAD_RMS_THRESHOLD
    import struct
    samples = struct.unpack(f"{len(data) // _BYTES_PER_SAMPLE}h", data)
    rms = (sum(s * s for s in samples) / len(samples)) ** 0.5
    return rms > threshold
