"""
麦克风 ASR 服务：按需启停，将识别结果带 epoch 标签送入 Orchestrator。
"""
import asyncio
import time
from loguru import logger
from app.config import settings
from app.mqtt import topics


class MicService:
    def __init__(self, orchestrator):
        self._orchestrator = orchestrator
        self._queue: asyncio.Queue = asyncio.Queue()
        self._mic = None
        self._consume_task: asyncio.Task | None = None
        self._asr_active = False
        self._current_epoch: int = 0

    @property
    def is_asr_active(self) -> bool:
        return self._asr_active

    def notify_speech_detected(self) -> None:
        """MicASR 检测到语音时调用，刷新 orchestrator 的会话计时器。"""
        self._orchestrator.refresh_idle_timer()

    async def start(self):
        """启动消费循环（仅一次，ASR 按需启停）。"""
        if not settings.QWEN_API_KEY:
            logger.warning("[MicService] QWEN_API_KEY not set, mic ASR disabled")
            return
        self._consume_task = asyncio.create_task(self._consume())
        logger.info("[MicService] consumer started")

    async def stop(self):
        """完全停止（程序退出时调用）。"""
        await self.stop_asr()
        if self._consume_task:
            self._consume_task.cancel()
            try:
                await self._consume_task
            except asyncio.CancelledError:
                pass
        logger.info("[MicService] stopped")

    async def start_asr(self, epoch: int = 0) -> None:
        """唤醒后启动 ASR 录音（由 Orchestrator 调用）。"""
        if not settings.MIC_ENABLED:
            return
        if not settings.QWEN_API_KEY:
            logger.warning("[MicService] ASR skipped (QWEN_API_KEY not set)")
            return
        if self._asr_active:
            return
        self._current_epoch = epoch
        from app.integrations.mic_asr import MicASR
        loop = asyncio.get_running_loop()
        self._mic = MicASR(loop, self._queue, on_speech_detected=self.notify_speech_detected)
        self._mic.start()
        self._asr_active = True
        logger.info(f"[MicService] ASR started | epoch={epoch}")

    async def stop_asr(self) -> None:
        """停止 ASR 录音（进入 SLEEPING 时调用）。"""
        if not self._asr_active:
            return
        if self._mic:
            self._mic.stop()
            self._mic = None
        self._asr_active = False
        logger.info("[MicService] ASR stopped")

    async def _consume(self):
        while True:
            item = await self._queue.get()
            if isinstance(item, str):
                text = item
                embedding = None
                duration_ms = 0
            else:
                text = (item or {}).get("text", "")
                embedding = (item or {}).get("speaker_embedding")
                duration_ms = int((item or {}).get("duration_ms") or 0)

            if not text or not str(text).strip():
                continue

            speaker_id = None
            speaker_name = None
            speaker_sim = 0.0
            try:
                from app.services import speaker_service
                speaker_id, speaker_name, speaker_sim = await speaker_service.identify_and_log(
                    text=str(text).strip(),
                    embedding=embedding,
                    duration_ms=duration_ms,
                )
            except Exception as e:
                logger.warning(f"[MicService] speaker identify failed: {e}")

            logger.info(
                f"[MicService] -> orchestrator: {str(text).strip()!r} "
                f"(epoch={self._current_epoch}) speaker={speaker_id or 'unknown'}"
            )
            await self._orchestrator.handle_input_text(
                topics.INPUT_TEXT,
                {
                    "figure_id": settings.FIGURE_ID,
                    "text": str(text).strip(),
                    "timestamp": time.time(),
                    "speaker_id": speaker_id,
                    "speaker_name": speaker_name,
                    "speaker_similarity": speaker_sim,
                    "_epoch": self._current_epoch,
                },
            )
