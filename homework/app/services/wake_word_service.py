"""
离线唤醒服务。

架构：
  WakeWordDetector（抽象基类）
    └── MockWakeDetector   ← 当前实现，WAKE_WORD_BACKEND=mock
    └── <RealDetector>     ← 后续替换，只需实现同一基类

WakeWordService 持有 detector，对外暴露：
  - start() / stop()
  - trigger()          ← 手动触发（测试 / MQTT 指令）
  - wait_for_wake()    ← 等待唤醒事件（供 orchestrator 调用）
  - is_awake           ← 当前是否处于已唤醒状态
  - reset()            ← 回到待唤醒状态
"""
import asyncio
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from loguru import logger
from app.config import settings


@dataclass
class WakeEvent:
    triggered: bool
    wake_word: str | None
    timestamp: float
    source: str  # "mock" | "manual" | "offline_engine"


class WakeWordDetector(ABC):
    """所有唤醒后端必须实现此接口。"""

    @abstractmethod
    async def start(self) -> None: ...

    @abstractmethod
    async def stop(self) -> None: ...

    @abstractmethod
    async def next_event(self) -> WakeEvent:
        """阻塞直到下一个唤醒事件到来。"""
        ...


class MockWakeDetector(WakeWordDetector):
    """
    [MOCK] 占位实现，不依赖任何真实离线唤醒引擎。
    支持两种触发方式：
      1. 定时自动触发（WAKE_WORD_TIMEOUT_MS 后自动 wake，模拟有人说唤醒词）
      2. 手动调用 trigger() 立即触发
    """

    def __init__(self):
        self._queue: asyncio.Queue[WakeEvent] = asyncio.Queue()
        self._auto_task: asyncio.Task | None = None

    async def start(self) -> None:
        logger.info(
            f"[WakeWord] MockWakeDetector started | "
            f"wake_word={settings.WAKE_WORD_NAME!r} "
            f"timeout_ms={settings.WAKE_WORD_TIMEOUT_MS}"
        )
        if settings.WAKE_WORD_TIMEOUT_MS > 0:
            self._auto_task = asyncio.create_task(self._auto_trigger())

    async def stop(self) -> None:
        if self._auto_task:
            self._auto_task.cancel()
            self._auto_task = None
        logger.info("[WakeWord] MockWakeDetector stopped")

    async def next_event(self) -> WakeEvent:
        return await self._queue.get()

    def trigger(self, source: str = "manual") -> None:
        """手动触发唤醒事件（线程安全）。"""
        event = WakeEvent(
            triggered=True,
            wake_word=settings.WAKE_WORD_NAME,
            timestamp=time.time(),
            source=source,
        )
        self._queue.put_nowait(event)
        logger.info(f"[WakeWord] event triggered | source={source!r} wake_word={event.wake_word!r}")

    async def _auto_trigger(self) -> None:
        delay_s = settings.WAKE_WORD_TIMEOUT_MS / 1000
        logger.debug(f"[WakeWord] mock auto-trigger in {delay_s}s")
        await asyncio.sleep(delay_s)
        self.trigger(source="mock")


class WakeWordService:
    """
    唤醒服务，供 orchestrator 调用。
    detector 可替换，上层接口不变。
    """

    def __init__(self, detector: WakeWordDetector):
        self._detector = detector
        self._awake = False
        self._enabled = settings.WAKE_WORD_ENABLED

    @property
    def is_awake(self) -> bool:
        return self._awake or not self._enabled

    async def start(self) -> None:
        if not self._enabled:
            logger.info("[WakeWord] disabled (WAKE_WORD_ENABLED=false), always awake")
            return
        await self._detector.start()

    async def stop(self) -> None:
        if self._enabled:
            await self._detector.stop()

    def trigger(self) -> None:
        """手动触发（测试 / MQTT 指令用）。"""
        if not self._enabled:
            return
        if isinstance(self._detector, MockWakeDetector):
            self._detector.trigger(source="manual")

    async def wait_for_wake(self) -> WakeEvent:
        """
        等待唤醒事件。如果已唤醒或功能禁用，立即返回。
        """
        if not self._enabled:
            return WakeEvent(triggered=True, wake_word=None, timestamp=time.time(), source="disabled")
        if self._awake:
            return WakeEvent(triggered=True, wake_word=settings.WAKE_WORD_NAME, timestamp=time.time(), source="already_awake")

        logger.info("[WakeWord] waiting for wake event...")
        event = await self._detector.next_event()
        self._awake = True
        logger.info(f"[WakeWord] AWAKE | source={event.source!r} wake_word={event.wake_word!r}")
        return event

    def reset(self) -> None:
        """回到待唤醒状态（对话结束后调用）。"""
        if not self._enabled or not settings.WAKE_WORD_AUTO_RESET:
            return
        self._awake = False
        logger.info("[WakeWord] reset to sleeping state")
        # 重新投入一个 auto-trigger（如果是 mock）
        if isinstance(self._detector, MockWakeDetector) and settings.WAKE_WORD_TIMEOUT_MS > 0:
            asyncio.get_running_loop().create_task(self._detector._auto_trigger())


def matches_wake_word(text: str) -> bool:
    """判断 ASR 文本是否包含唤醒词（兼容有无逗号变体）。"""
    normalized = text.replace("，", "").replace(",", "")
    target = settings.WAKE_WORD_NAME.replace("，", "").replace(",", "")
    return target in normalized


def create_wake_service() -> WakeWordService:
    """工厂函数：根据 WAKE_WORD_BACKEND 创建对应 detector。"""
    backend = settings.WAKE_WORD_BACKEND.lower()
    logger.info(f"[WakeWord] backend={backend!r} enabled={settings.WAKE_WORD_ENABLED}")

    if backend == "mock":
        detector = MockWakeDetector()
    else:
        raise NotImplementedError(
            f"Wake word backend {backend!r} not implemented. "
            f"Implement WakeWordDetector and register it here."
        )
    return WakeWordService(detector)
