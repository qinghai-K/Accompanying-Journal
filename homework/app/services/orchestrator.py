"""Orchestrator — 状态机驱动的主控服务模块

该模块定义了 Orchestrator 类，负责协调各个服务组件，管理手办的状态转换，
处理用户输入并生成响应。

状态：
  SLEEPING     → 等待唤醒词
  AWAKE_IDLE   → 已唤醒，等待用户开口（有空闲超时）
  PROCESSING   → LLM + TTS 处理中
  SPEAKING     → TTS 播放中（与 PROCESSING 合并）

转换：
  SLEEPING   --[wake event]-->  AWAKE_IDLE
  AWAKE_IDLE --[speech text]--> PROCESSING
  AWAKE_IDLE --[idle timeout]--> SLEEPING
  PROCESSING --[done/error]-->  SLEEPING  (AUTO_RESET=true)
                              → AWAKE_IDLE (AUTO_RESET=false)
"""
import asyncio
import re as _re
import time
from dataclasses import dataclass, field
from enum import Enum
from loguru import logger
from app.mqtt.client import MQTTClient
from app.mqtt import topics
from app.models.enums import Emotion, Expression, SpeakingState
from app.models.schemas import TextInput, ExpressionState, SpeakingStateMsg
from app.services import emotion_service, memory_service, asr_service
from app.services import emotion_broadcast_service
from app.services.stream_pipeline import run_stream_pipeline
from app.services.wake_word_service import WakeWordService
from app.config import settings

_CJK_RE = _re.compile(r'[一-鿿]')

def _has_cjk(s: str) -> bool:
    return bool(_CJK_RE.search(s))


class VoiceState(str, Enum):
    """语音状态枚举
    
    定义了 Orchestrator 的状态机状态。
    """
    SLEEPING = "sleeping"    # 睡眠状态，等待唤醒词
    AWAKE_IDLE = "awake_idle"  # 唤醒后空闲状态，等待用户输入
    PROCESSING = "processing"  # 处理中状态
    SPEAKING = "speaking"    # 说话状态


@dataclass
class _SessionCtx:
    session_id: str
    figure_id: str
    user_id: str
    state: VoiceState = VoiceState.SLEEPING
    current_cancel: asyncio.Event | None = None
    idle_timer_task: asyncio.Task | None = None
    epoch: int = 0
    memory_suppress_turns: int = 0
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class Orchestrator:
    """服务协调器类

    负责管理手办的状态，处理用户输入，协调各个服务组件的工作。
    """

    _RESET_KEYWORDS = (
        "忘记之前", "清空记忆", "忘掉之前", "忘掉刚才", "清除记忆", "重置记忆",
        "别提游戏了", "不要再说打游戏", "不要参考之前", "换个话题", "重新开始",
    )

    def __init__(self, mqtt: MQTTClient, wake_service: WakeWordService | None = None):
        """初始化 Orchestrator
        
        Args:
            mqtt: MQTT 客户端实例
            wake_service: 唤醒词服务实例
        """
        self.mqtt = mqtt
        self._wake = wake_service
        # 语音/麦克风会话（单例状态机）
        self._state = VoiceState.SLEEPING  # 初始状态为睡眠
        self._current_cancel: asyncio.Event | None = None  # 当前取消事件
        self._idle_timer_task: asyncio.Task | None = None  # 空闲计时器任务
        # epoch 用于丢弃唤醒前已入队的 ASR 文本
        self._session_epoch: int = 0

        # 文本多人会话：按 session_id 隔离状态/打断/空闲计时
        self._sessions: dict[str, _SessionCtx] = {}
        self._mic_service = None  # 由 main.py 注入
        self._memory_suppress_turns: int = 0  # 剩余禁用历史注入的轮数

        # 订阅 MQTT 主题
        mqtt.subscribe(topics.INPUT_TEXT, self.handle_input_text)
        mqtt.subscribe(topics.INPUT_AUDIO, self._handle_audio_mqtt)

    def set_mic_service(self, mic_service) -> None:
        """设置麦克风服务
        
        Args:
            mic_service: 麦克风服务实例
        """
        self._mic_service = mic_service

    # ------------------------------------------------------------------ #
    #  状态机辅助                                                          #
    # ------------------------------------------------------------------ #

    def _set_state(self, new_state: VoiceState) -> None:
        """设置状态
        
        Args:
            new_state: 新状态
        """
        if self._state != new_state:
            logger.info(f"[Orchestrator] state: {self._state.value} → {new_state.value}")
            self._state = new_state

    def _cancel_idle_timer(self) -> None:
        """取消空闲计时器
        """
        if self._idle_timer_task and not self._idle_timer_task.done():
            self._idle_timer_task.cancel()
            self._idle_timer_task = None

    def _start_idle_timer(self) -> None:
        """启动空闲计时器
        
        当用户空闲超过一定时间后，自动进入睡眠状态。
        """
        self._cancel_idle_timer()
        if not settings.ORCHESTRATOR_SLEEP_ENABLED:
            return
        timeout_s = 15.0  # 会话空闲超时固定 15s

        async def _timer():
            await asyncio.sleep(timeout_s)
            # 只在 AWAKE_IDLE 时才 sleep，processing/speaking 期间不触发
            if self._state == VoiceState.AWAKE_IDLE:
                logger.info(f"[Orchestrator] session idle {timeout_s:.0f}s, going to sleep")
                await self._go_to_sleep()

        self._idle_timer_task = asyncio.create_task(_timer())

    def refresh_idle_timer(self) -> None:
        """刷新空闲计时器
        
        任何活动（speech detected / final / reply done）都调用此方法刷新计时器。
        """
        if self._state not in (VoiceState.AWAKE_IDLE, VoiceState.PROCESSING, VoiceState.SPEAKING):
            return
        self._start_idle_timer()

    async def _go_to_sleep(self) -> None:
        """进入睡眠状态
        """
        self._cancel_idle_timer()
        self._set_state(VoiceState.SLEEPING)
        self._session_epoch += 1
        if self._wake:
            self._wake.reset()
        if self._mic_service:
            await self._mic_service.stop_asr()

    async def _wake_up(self) -> None:
        """唤醒
        """
        self._session_epoch += 1
        self._set_state(VoiceState.AWAKE_IDLE)
        if self._mic_service:
            await self._mic_service.start_asr(self._session_epoch)
        self._start_idle_timer()

    def _get_or_create_session(self, session_id: str, figure_id: str, user_id: str) -> _SessionCtx:
        ctx = self._sessions.get(session_id)
        if ctx is None:
            ctx = _SessionCtx(session_id=session_id, figure_id=figure_id, user_id=user_id)
            self._sessions[session_id] = ctx
        else:
            # 允许同 session_id 更新 figure/user（兼容客户端字段变化）
            ctx.figure_id = figure_id
            ctx.user_id = user_id
        return ctx

    def _cancel_session_idle_timer(self, ctx: _SessionCtx) -> None:
        if ctx.idle_timer_task and not ctx.idle_timer_task.done():
            ctx.idle_timer_task.cancel()
            ctx.idle_timer_task = None

    def _start_session_idle_timer(self, ctx: _SessionCtx) -> None:
        self._cancel_session_idle_timer(ctx)
        if not settings.ORCHESTRATOR_SLEEP_ENABLED:
            return
        timeout_s = 15.0

        async def _timer():
            await asyncio.sleep(timeout_s)
            if ctx.state == VoiceState.AWAKE_IDLE:
                logger.info(f"[Orchestrator] session={ctx.session_id} idle {timeout_s:.0f}s, sleeping")
                ctx.state = VoiceState.SLEEPING
                ctx.epoch += 1

        ctx.idle_timer_task = asyncio.create_task(_timer())

    # ------------------------------------------------------------------ #
    #  唤醒循环（由 main.py 启动为后台 Task）                              #
    # ------------------------------------------------------------------ #

    async def run_wake_loop(self) -> None:
        """持续等待唤醒事件，驱动状态机。"""
        if not settings.WAKE_WORD_ENABLED or not self._wake:
            await self._wake_up()
            return

        while True:
            if self._state == VoiceState.SLEEPING:
                await self._wake.wait_for_wake()
                await self._wake_up()
            else:
                await asyncio.sleep(0.3)

    # ------------------------------------------------------------------ #
    #  输入处理                                                            #
    # ------------------------------------------------------------------ #

    async def _handle_audio_mqtt(self, topic: str, data: dict):
        """处理 MQTT 音频输入
        
        Args:
            topic: MQTT 主题
            data: 消息数据
        """
        figure_id = data.get("figure_id", "figure01")
        audio_path = data.get("audio_path", "")
        if not audio_path:
            logger.warning("[Orchestrator] audio input missing audio_path")
            return
        await self.handle_audio_input(figure_id, audio_path)

    async def handle_audio_input(self, figure_id: str, audio_path: str):
        """处理音频输入
        
        Args:
            figure_id: 手办 ID
            audio_path: 音频文件路径
        """
        logger.info(f"[Orchestrator] audio input: {audio_path!r}")
        text = await asr_service.recognize_file(audio_path)
        if not text:
            logger.warning(f"[Orchestrator] ASR returned empty, dropping: {audio_path!r}")
            return
        await self.handle_input_text(
            topics.INPUT_TEXT,
            {"figure_id": figure_id, "text": text, "timestamp": time.time()},
        )

    async def handle_input_text(self, topic: str, data: dict):
        """处理文本输入
        
        Args:
            topic: MQTT 主题
            data: 消息数据
        """
        # epoch 检查：丢弃唤醒前入队的旧文本
        msg_epoch = data.get("_epoch")
        if msg_epoch is not None and msg_epoch != self._session_epoch:
            logger.debug(f"[Orchestrator] stale text (epoch {msg_epoch} != {self._session_epoch}), discarded")
            return

        try:
            msg = TextInput(**{k: v for k, v in data.items() if not k.startswith("_")})
            if msg.timestamp is None:
                msg.timestamp = time.time()
        except Exception as e:
            logger.warning(f"[Orchestrator] invalid input: {e}")
            return

        # 兼容旧客户端：不带 session_id/user_id 时，沿用原“语音单例会话”逻辑
        is_multi_session = bool(msg.session_id or msg.user_id)

        # 计算 session_id/user_id（保证同 figure 下不同用户默认隔离）
        user_id = (msg.user_id or "").strip()
        if not user_id:
            user_id = msg.figure_id
        session_id = (msg.session_id or "").strip()
        if not session_id:
            session_id = f"{msg.figure_id}:{user_id}" if (msg.user_id and not msg.session_id) else msg.figure_id

        if not is_multi_session and self._state == VoiceState.SLEEPING:
            logger.info(f"[Orchestrator] sleeping, ignoring: {msg.text!r}")
            return

        if is_multi_session:
            ctx = self._get_or_create_session(session_id=session_id, figure_id=msg.figure_id, user_id=user_id)
            async with ctx.lock:
                await self._handle_text_for_session(msg, ctx)
        else:
            await self._handle_text_singleton(msg)

    async def _barge_in_check(self, current_cancel: asyncio.Event | None, label: str) -> bool:
        """若当前正在说话，发送打断信号。返回 True 表示触发了打断。"""
        if current_cancel and not current_cancel.is_set():
            logger.info(f"[Orchestrator] {label} barge-in")
            current_cancel.set()
            await asyncio.sleep(0.05)
            return True
        return False

    async def _publish_listening(self, figure_id: str, user_id: str, session_id: str) -> None:
        """发布 LISTENING 状态和表情。"""
        await self.mqtt.publish(
            topics.SPEAKING_STATE,
            SpeakingStateMsg(figure_id=figure_id, user_id=user_id, session_id=session_id, state=SpeakingState.LISTENING).model_dump(),
        )
        await self.mqtt.publish(
            topics.EXPRESSION_STATE,
            ExpressionState(figure_id=figure_id, user_id=user_id, session_id=session_id, expression=Expression.LISTENING, emotion=Emotion.NEUTRAL).model_dump(),
        )

    async def _execute_turn(self, msg: TextInput, ctx: _SessionCtx, cancel_idle, start_idle) -> None:
        """执行一轮对话的通用逻辑。"""
        cancel_idle()

        if ctx.state == VoiceState.SPEAKING:
            await self._barge_in_check(ctx.current_cancel, f"session={ctx.session_id}")

        cancel_event = asyncio.Event()
        ctx.current_cancel = cancel_event
        ctx.state = VoiceState.PROCESSING

        await self._publish_listening(ctx.figure_id, ctx.user_id, ctx.session_id)

        ctx.memory_suppress_turns = await self._process_turn(
            figure_id=ctx.figure_id,
            user_id=ctx.user_id,
            session_id=ctx.session_id,
            text=msg.text,
            cancel_event=cancel_event,
            memory_suppress_turns=ctx.memory_suppress_turns,
            share_emotion=msg.share_emotion,
            room_id=msg.room_id,
            share_anonymous=msg.share_anonymous,
        )

        ctx.state = VoiceState.AWAKE_IDLE
        start_idle()

    async def _handle_text_singleton(self, msg: TextInput) -> None:
        """旧逻辑：单会话状态机（主要给麦克风/单客户端使用）。"""
        fid = msg.figure_id
        user_id = msg.speaker_id or fid
        session_id = fid if user_id == fid else f"{fid}:{user_id}"

        if msg.speaker_id:
            try:
                await self.mqtt.publish(
                    topics.SPEAKER_IDENTIFIED,
                    {
                        "figure_id": fid,
                        "user_id": user_id,
                        "session_id": session_id,
                        "speaker_id": msg.speaker_id,
                        "speaker_name": msg.speaker_name or msg.speaker_id,
                        "similarity": msg.speaker_similarity,
                        "timestamp": msg.timestamp,
                    },
                )
            except Exception:
                pass

        logger.info(f"[Orchestrator] received: {msg.text!r}")

        ctx = _SessionCtx(
            session_id=session_id,
            figure_id=fid,
            user_id=user_id,
            state=self._state,
            current_cancel=self._current_cancel,
            memory_suppress_turns=self._memory_suppress_turns,
        )

        await self._execute_turn(
            msg, ctx,
            cancel_idle=self._cancel_idle_timer,
            start_idle=self.refresh_idle_timer,
        )

        self._state = ctx.state
        self._current_cancel = ctx.current_cancel
        self._memory_suppress_turns = ctx.memory_suppress_turns

        if self._wake:
            self._wake.reset()

    async def _handle_text_for_session(self, msg: TextInput, ctx: _SessionCtx) -> None:
        """多人会话：按 ctx.session_id 隔离状态/打断/空闲计时。"""
        if ctx.state == VoiceState.SLEEPING:
            ctx.state = VoiceState.AWAKE_IDLE
            ctx.epoch += 1

        await self._execute_turn(
            msg, ctx,
            cancel_idle=lambda: self._cancel_session_idle_timer(ctx),
            start_idle=lambda: self._start_session_idle_timer(ctx),
        )

    async def _process_turn(
        self,
        figure_id: str,
        user_id: str,
        session_id: str,
        text: str,
        cancel_event: asyncio.Event,
        memory_suppress_turns: int = 0,
        share_emotion: bool | None = None,
        room_id: str | None = None,
        share_anonymous: bool | None = None,
    ) -> int:
        """处理一轮对话。返回更新后的 memory_suppress_turns。"""
        is_reset_cmd = any(kw in text for kw in self._RESET_KEYWORDS)

        if is_reset_cmd:
            await memory_service.clear_context(session_id)
            memory_suppress_turns = 4
            logger.info(f"[Orchestrator] memory reset for session={session_id}, suppress=4")

        memory_cleared = is_reset_cmd
        if not is_reset_cmd and memory_suppress_turns > 0:
            memory_suppress_turns -= 1
            memory_cleared = True
            logger.debug(f"[Orchestrator] history suppressed for session={session_id}, left={memory_suppress_turns}")

        # 短情绪输入也不注入长期记忆（中：≤6字 / 英：≤2词）
        _stripped = text.strip()
        _is_short_emotion = len(_stripped) <= 6 or len(_stripped.split()) <= 2

        # ── 关键路径优化：先用本地快速情绪启动 LLM，千问 API 在后台并行 ──
        quick_result = emotion_service.quick_emotion(figure_id, text)
        qwen_task = asyncio.create_task(emotion_service.detect_emotion(figure_id, text))
        mem_task = asyncio.create_task(_gather_memory(session_id, user_id))

        # 立即发布快速情绪（前端能看到情绪变化）
        await self.mqtt.publish(topics.EMOTION_USER, quick_result.model_dump())

        # 情感广播也用快速结果先发（房间内实时性优先）
        await emotion_broadcast_service.maybe_publish_room_broadcast(
            self.mqtt,
            figure_id=figure_id,
            user_id=user_id,
            session_id=session_id,
            user_text=text,
            emotion_result=quick_result,
            msg_share=share_emotion,
            msg_room=room_id,
            msg_anon=share_anonymous,
        )

        # 等待记忆（DB 查询，很快）
        context, long_term_summary = await mem_task
        if memory_cleared or _is_short_emotion:
            context = []
            long_term_summary = ""

        # ── 启动 LLM 流式生成（不等待千问情绪） ──
        if is_reset_cmd:
            _reset_text = "好，之前的话题先放一边，我们重新聊。" if _has_cjk(text) else "Alright, let's put that aside and start fresh."
            async def _reset_gen():
                for ch in _reset_text:
                    yield ch
            stream_task = asyncio.create_task(run_stream_pipeline(
                mqtt=self.mqtt,
                figure_id=figure_id,
                user_id=user_id,
                session_id=session_id,
                text=text,
                emotion=quick_result.emotion,
                context=[],
                long_term_summary="",
                cancel_event=cancel_event,
                role_style=quick_result.role_style,
                token_gen_override=_reset_gen(),
                memory_cleared=True,
            ))
        else:
            stream_task = asyncio.create_task(run_stream_pipeline(
                mqtt=self.mqtt,
                figure_id=figure_id,
                user_id=user_id,
                session_id=session_id,
                text=text,
                emotion=quick_result.emotion,
                context=context,
                long_term_summary=long_term_summary,
                cancel_event=cancel_event,
                role_style=quick_result.role_style,
                memory_cleared=memory_cleared,
            ))

        # ── LLM 已经跑起来了，现在等千问情绪结果（用于记忆存储和表情修正） ──
        try:
            accurate_result = await qwen_task
            accurate_result.user_id = user_id
            accurate_result.session_id = session_id
        except Exception:
            logger.warning("[Orchestrator] qwen emotion failed, using quick result for memory")
            accurate_result = quick_result

        # 如果千问结果和快速结果不同，再发一次情绪更新（前端/记忆用准确值）
        if accurate_result.emotion != quick_result.emotion:
            await self.mqtt.publish(topics.EMOTION_USER, accurate_result.model_dump())
            # 表情也跟着更新
            await emotion_broadcast_service.maybe_publish_room_broadcast(
                self.mqtt,
                figure_id=figure_id,
                user_id=user_id,
                session_id=session_id,
                user_text=text,
                emotion_result=accurate_result,
                msg_share=share_emotion,
                msg_room=room_id,
                msg_anon=share_anonymous,
            )

        # 等待流式流水线完成
        try:
            full_reply = await stream_task
        except Exception as e:
            logger.error(f"[Orchestrator] stream pipeline error: {e}")
            full_reply = ""

        # 用准确的千问情绪存储记忆
        if full_reply:
            await memory_service.save_turn(session_id, "user", text, accurate_result.emotion.value)
            await memory_service.save_turn(session_id, "assistant", full_reply, accurate_result.emotion.value)
            await memory_service.extract_and_save_long_term(user_id, text)

        return memory_suppress_turns

    async def publish_system_state(self, state: str):
        """发布系统状态
        
        Args:
            state: 系统状态
        """
        await self.mqtt.publish(topics.SYSTEM_STATE, {
            "state": state,
            "timestamp": time.time(),
        })


async def _gather_memory(session_id: str, user_id: str):
    """并行获取会话上下文和长期记忆摘要
    
    Args:
        session_id: 会话 ID
        user_id: 用户 ID
    
    Returns:
        包含上下文和长期记忆摘要的元组
    """
    return await asyncio.gather(
        memory_service.get_context(session_id),
        memory_service.get_long_term_summary(user_id),
    )
