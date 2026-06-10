"""
流式对话流水线。

链路：
  stream_doubao_chat (token流)
    → sentence_splitter (切句, Queue[str])
    → tts_worker (TTS合成, Queue[TtsSegment])
    → 本机播放 / MQTT 发布

状态机：idle → thinking → speaking → idle
中断：通过 cancel_event (asyncio.Event) 通知各阶段退出，支持 barge-in 打断
"""
import asyncio
import re
import time
import threading
from loguru import logger
from app.models.enums import Emotion, Expression, SpeakingState
from app.models.schemas import TtsSegment, SpeakingStateMsg, VisemeEvent, DialogStreamChunk
from app.mqtt import topics
from app.services import tts_service
from app.config import settings

# 切句：中英文句末标点切分；逗号/分号只在缓冲区够长时切
# 英文句号仅在后跟空格/换行/结尾时切，避免误切 "3.14" "Mr. Smith" 等
_SENTENCE_END = re.compile(r"[。！？…\n!?]|\.(?=\s|$)")
_SENTENCE_SOFT = re.compile(r"[，、；,;:]")
_SOFT_MIN = 20       # 软切分最小长度（逗号从句至少约20字才切）
_MAX_BUFFER = 60     # 强制切分上限（兼容英文较长从句）
_MIN_SEND = 6        # 低于此长度的句子不单独发送，合并到下一句
_PUNCT_ONLY = re.compile(r"^[\s\W]+$")


def _speaking_expression(emotion: Emotion) -> Expression:
    if emotion in (Emotion.HAPPY, Emotion.SHY):
        return Expression.SPEAKING_HAPPY
    if emotion in (Emotion.SAD, Emotion.ANXIOUS):
        return Expression.SPEAKING_SAD
    return Expression.SPEAKING_NEUTRAL


async def _publish_speaking_state(mqtt, figure_id: str, state: SpeakingState):
    await mqtt.publish(topics.SPEAKING_STATE,
                       SpeakingStateMsg(figure_id=figure_id, state=state).model_dump())


async def _publish_expression(mqtt, figure_id: str, expression: Expression, emotion: Emotion):
    from app.models.schemas import ExpressionState
    await mqtt.publish(topics.EXPRESSION_STATE,
                       ExpressionState(figure_id=figure_id, expression=expression, emotion=emotion).model_dump())


class _WavAudioPlayer:
    def __init__(self):
        import pyaudio
        self._pyaudio = pyaudio.PyAudio()
        self._stream = None
        self._stream_params = None
        self._lock = threading.Lock()

    def _ensure_stream(self, sampwidth: int, channels: int, rate: int):
        fmt = self._pyaudio.get_format_from_width(sampwidth)
        params = (fmt, channels, rate)
        if self._stream is not None and self._stream_params == params:
            return

        if self._stream is not None:
            try:
                self._stream.stop_stream()
            except Exception:
                pass
            try:
                self._stream.close()
            except Exception:
                pass
            self._stream = None
            self._stream_params = None

        self._stream = self._pyaudio.open(
            format=fmt,
            channels=channels,
            rate=rate,
            output=True,
        )
        self._stream_params = params

    def play_wav_file(self, audio_path: str, stop_flag: threading.Event) -> None:
        import wave

        with self._lock:
            with wave.open(audio_path, "rb") as wf:
                self._ensure_stream(wf.getsampwidth(), wf.getnchannels(), wf.getframerate())

                chunk = 1024
                data = wf.readframes(chunk)
                while data and not stop_flag.is_set():
                    self._stream.write(data)
                    data = wf.readframes(chunk)


_audio_player: _WavAudioPlayer | None = None


def _get_audio_player() -> _WavAudioPlayer:
    global _audio_player
    if _audio_player is None:
        _audio_player = _WavAudioPlayer()
    return _audio_player


async def _sleep_or_cancel(duration_ms: int, cancel_event: asyncio.Event) -> None:
    """等待 duration_ms 或直到 cancel_event 被触发。"""
    try:
        await asyncio.wait_for(cancel_event.wait(), timeout=duration_ms / 1000)
    except asyncio.TimeoutError:
        pass


async def _play_audio(audio_path: str | None, duration_ms: int,
                      cancel_event: asyncio.Event) -> None:
    """本机播放 WAV，cancel_event 触发时立即停止流。"""
    if not settings.TTS_PLAY_AUDIO or not audio_path:
        await _sleep_or_cancel(duration_ms, cancel_event)
        return

    try:
        if not str(audio_path).lower().endswith(".wav"):
            await _sleep_or_cancel(duration_ms, cancel_event)
            return

        loop = asyncio.get_running_loop()
        stop_flag = threading.Event()

        player = _get_audio_player()
        play_future = loop.run_in_executor(None, player.play_wav_file, audio_path, stop_flag)
        cancel_task = asyncio.create_task(cancel_event.wait())

        done, pending = await asyncio.wait(
            {play_future, cancel_task},
            return_when=asyncio.FIRST_COMPLETED,
        )

        if cancel_task in done:
            stop_flag.set()
            await play_future

        for task in pending:
            task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)
    except Exception as e:
        logger.warning(f"[StreamPipeline] audio playback failed: {e}")
        await asyncio.sleep(duration_ms / 1000)


async def sentence_splitter(token_gen, sentence_queue: asyncio.Queue,
                             cancel_event: asyncio.Event):
    buf = ""
    pending = ""   # 上一个太短的句子，等待合并
    idx = 0
    total_tokens = 0
    try:
        async for token in token_gen:
            if cancel_event.is_set():
                logger.debug(f"[StreamPipeline] splitter cancelled after {total_tokens} tokens")
                break
            buf += token
            total_tokens += 1
            should_cut = (
                _SENTENCE_END.search(buf)
                or (_SENTENCE_SOFT.search(buf) and len(buf) >= _SOFT_MIN)
                or len(buf) >= _MAX_BUFFER
            )
            if should_cut:
                sentence = buf.strip()
                buf = ""
                if not sentence or _PUNCT_ONLY.match(sentence):
                    logger.debug(f"[StreamPipeline] filtered punct-only: {sentence!r}")
                    continue
                # 太短则先缓存，等下一句合并
                if len(sentence) < _MIN_SEND:
                    pending = (pending + sentence) if pending else sentence
                    continue
                if pending:
                    sentence = pending + sentence
                    pending = ""
                await sentence_queue.put((idx, sentence))
                idx += 1
        # flush
        remainder = (pending + buf.strip()) if pending else buf.strip()
        if remainder and not cancel_event.is_set():
            if not _PUNCT_ONLY.match(remainder):
                logger.debug(f"[StreamPipeline] flush remainder: {remainder!r}")
                await sentence_queue.put((idx, remainder))
        logger.debug(f"[StreamPipeline] splitter done | tokens={total_tokens}")
    finally:
        await sentence_queue.put(None)


async def tts_worker(figure_id: str, sentence_queue: asyncio.Queue,
                     audio_queue: asyncio.Queue, cancel_event: asyncio.Event):
    try:
        while True:
            item = await sentence_queue.get()
            if item is None or cancel_event.is_set():
                break
            idx, sentence = item
            segment = await tts_service.synthesize_segment(figure_id, idx, sentence)
            await audio_queue.put(segment)
    finally:
        await audio_queue.put(None)


async def run_stream_pipeline(
    mqtt,
    figure_id: str,
    text: str,
    emotion: Emotion,
    context: list[dict] | None,
    long_term_summary: str,
    cancel_event: asyncio.Event,
    user_id: str | None = None,
    session_id: str | None = None,
    role_style: str = "",
    memory_cleared: bool = False,
    token_gen_override=None,
):
    """
    完整流式流水线主函数。
    由 orchestrator 调用，cancel_event 可从外部触发中断（barge-in）。
    返回完整回复文本（用于保存记忆）。
    """
    from app.integrations.doubao_llm import stream_doubao_chat

    sentence_queue: asyncio.Queue = asyncio.Queue()
    audio_queue: asyncio.Queue = asyncio.Queue()
    t_start = time.monotonic()

    await mqtt.publish(
        topics.SPEAKING_STATE,
        SpeakingStateMsg(figure_id=figure_id, user_id=user_id, session_id=session_id, state=SpeakingState.THINKING).model_dump(),
    )
    from app.models.schemas import ExpressionState
    await mqtt.publish(
        topics.EXPRESSION_STATE,
        ExpressionState(figure_id=figure_id, user_id=user_id, session_id=session_id, expression=Expression.THINKING, emotion=emotion).model_dump(),
    )

    token_gen = token_gen_override if token_gen_override is not None else \
        stream_doubao_chat(figure_id, text, emotion.value, context, long_term_summary, role_style, memory_cleared)

    splitter_task = asyncio.create_task(
        sentence_splitter(token_gen, sentence_queue, cancel_event))
    tts_task = asyncio.create_task(
        tts_worker(figure_id, sentence_queue, audio_queue, cancel_event))

    full_reply_parts = []
    segment_count = 0
    speaking_started = False
    interrupted = False

    try:
        while True:
            segment: TtsSegment | None = await audio_queue.get()
            if segment is None:
                break
            if cancel_event.is_set():
                interrupted = True
                break

            if not speaking_started:
                speaking_started = True
                first_latency = time.monotonic() - t_start
                logger.info(
                    f"[StreamPipeline] TTS start | emotion={emotion.value} "
                    f"first_latency={first_latency:.2f}s"
                )
                await mqtt.publish(
                    topics.SPEAKING_STATE,
                    SpeakingStateMsg(figure_id=figure_id, user_id=user_id, session_id=session_id, state=SpeakingState.SPEAKING).model_dump(),
                )
                await mqtt.publish(
                    topics.EXPRESSION_STATE,
                    ExpressionState(
                        figure_id=figure_id,
                        user_id=user_id,
                        session_id=session_id,
                        expression=_speaking_expression(emotion),
                        emotion=emotion,
                    ).model_dump(),
                )

            full_reply_parts.append(segment.text)
            segment_count += 1

            await mqtt.publish(topics.DIALOG_STREAM, DialogStreamChunk(
                figure_id=figure_id,
                user_id=user_id,
                session_id=session_id,
                segment_index=segment.segment_index,
                text=segment.text,
            ).model_dump())
            await mqtt.publish(
                topics.TTS_SEGMENT,
                TtsSegment(
                    figure_id=segment.figure_id,
                    user_id=user_id,
                    session_id=session_id,
                    segment_index=segment.segment_index,
                    text=segment.text,
                    audio_url=segment.audio_url,
                    duration_ms=segment.duration_ms,
                    mouth_open_level=segment.mouth_open_level,
                ).model_dump(),
            )
            await mqtt.publish(topics.EXPRESSION_VISEME,
                               VisemeEvent(figure_id=figure_id, user_id=user_id, session_id=session_id, mouth_open_level=0.6).model_dump())

            await _play_audio(segment.audio_url, segment.duration_ms, cancel_event)

            if cancel_event.is_set():
                interrupted = True
                break

            await mqtt.publish(topics.EXPRESSION_VISEME,
                               VisemeEvent(figure_id=figure_id, user_id=user_id, session_id=session_id, mouth_open_level=0.0).model_dump())

    finally:
        splitter_task.cancel()
        tts_task.cancel()
        await asyncio.gather(splitter_task, tts_task, return_exceptions=True)

    full_reply = "".join(full_reply_parts)
    total_s = time.monotonic() - t_start

    if interrupted:
        logger.info(
            f"[StreamPipeline] interrupted | played={segment_count} segs "
            f"reply_so_far={full_reply!r} total={total_s:.2f}s"
        )
    elif not full_reply:
        logger.warning(
            f"[StreamPipeline] empty reply | segs={segment_count} "
            f"cancelled={cancel_event.is_set()} total={total_s:.2f}s"
        )
    else:
        logger.info(
            f"[StreamPipeline] done | {segment_count} segs "
            f"reply={full_reply!r} total={total_s:.2f}s"
        )

    await mqtt.publish(
        topics.SPEAKING_STATE,
        SpeakingStateMsg(figure_id=figure_id, user_id=user_id, session_id=session_id, state=SpeakingState.IDLE).model_dump(),
    )
    await mqtt.publish(
        topics.EXPRESSION_STATE,
        ExpressionState(figure_id=figure_id, user_id=user_id, session_id=session_id, expression=Expression.NEUTRAL, emotion=emotion).model_dump(),
    )
    await mqtt.publish(topics.EXPRESSION_VISEME,
                       VisemeEvent(figure_id=figure_id, user_id=user_id, session_id=session_id, mouth_open_level=0.0).model_dump())

    from app.models.schemas import DialogResult
    await mqtt.publish(topics.DIALOG_FINAL, DialogResult(
        figure_id=figure_id,
        user_id=user_id,
        session_id=session_id,
        reply=full_reply,
        emotion=emotion,
        role_emotion=emotion.value,
    ).model_dump())

    return full_reply
