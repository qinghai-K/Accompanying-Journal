"""数据模型定义模块

该模块使用 Pydantic 定义了应用中使用的各种数据模型，包括输入、输出和事件模型。
"""
from pydantic import BaseModel
from .enums import Emotion, Expression, SpeakingState


class TextInput(BaseModel):
    """文本输入模型
    
    用于接收用户输入的文本消息。
    """
    figure_id: str  # 手办 ID
    # 多人/多会话支持：客户端可选传入 user_id / session_id
    # - user_id: 标识“人”（用于长期记忆）
    # - session_id: 标识“会话/房间”（用于短期上下文隔离）
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    # 情绪是否广播到同 room 的其他客户端（服务端 SQLite 持久化默认值）
    share_emotion: bool | None = None  # 是否分享情绪
    # 广播范围：必须存在合法 room_id 才会发布广播 topic
    room_id: str | None = None  # 房间 ID
    # 广播是否匿名（省略 user_id、清空 source_text）
    share_anonymous: bool | None = None  # 是否匿名分享
    text: str  # 输入文本
    timestamp: float | None = None  # 时间戳（客户端可选，服务端自动填充）
    speaker_id: str | None = None  # 说话人 ID
    speaker_name: str | None = None  # 说话人姓名
    speaker_similarity: float = 0.0  # 说话人相似度


class EmotionResult(BaseModel):
    """情绪分析结果模型
    
    用于返回情绪分析的结果。
    """
    figure_id: str  # 手办 ID
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    emotion: Emotion  # 情绪类型
    confidence: float  # 置信度
    source_text: str  # 源文本
    role_style: str = ""  # 角色风格


class FaceEmotionValue(BaseModel):
    """摄像头人脸表情 → 情绪与情绪价值结果。"""

    figure_id: str
    emotion: Emotion
    confidence: float
    dominant_emotion: str = ""
    emotion_scores: dict = {}
    value_0_100: int = 50
    valence_minus1_1: float = 0.0
    arousal_0_1: float = 0.2
    explanation_zh: str = ""
    timestamp: float = 0.0
    # OpenCV Haar 检测结果（用于前端展示「是否入镜」，非身份识别）
    face_detected: bool = False
    face_count: int = 0


class EmotionBroadcast(BaseModel):
    """房间级情绪广播（仅当用户同意且存在 room_id 时由后端发布）。"""

    figure_id: str
    room_id: str
    emotion: Emotion
    confidence: float
    timestamp: float
    session_id: str | None = None
    anonymous: bool = False
    user_id: str | None = None
    source_text: str = ""


class RoomJoin(BaseModel):
    """加入房间（presence）。"""

    figure_id: str
    room_id: str
    user_id: str
    display_name: str = ""
    timestamp: float


class RoomLeave(BaseModel):
    """离开房间（presence）。"""

    figure_id: str
    room_id: str
    user_id: str
    timestamp: float


class RoomPresenceSnapshot(BaseModel):
    """房间成员快照（服务端广播）。"""

    figure_id: str
    room_id: str
    members: list[dict]  # [{user_id, display_name, last_seen_ts}]
    timestamp: float


class ComfortSend(BaseModel):
    """用户给房间内某人发送安慰（或群体安慰）。"""

    figure_id: str
    room_id: str
    from_user_id: str
    to_user_id: str | None = None
    text: str
    timestamp: float


class ComfortMessage(BaseModel):
    """服务端转发到房间的安慰消息。"""

    figure_id: str
    room_id: str
    from_user_id: str
    to_user_id: str | None = None
    text: str
    timestamp: float


class EmotionHistoryRequest(BaseModel):
    """请求房间情绪历史。"""

    figure_id: str
    room_id: str
    request_id: str
    limit: int = 20
    timestamp: float


class EmotionHistoryResponse(BaseModel):
    """房间情绪历史响应。"""

    figure_id: str
    room_id: str
    request_id: str
    ok: bool
    items: list[dict] = []  # list[EmotionBroadcast-like dict]
    error: str = ""
    timestamp: float = 0.0


class DialogResult(BaseModel):
    """对话结果模型
    
    用于返回对话的结果。
    """
    figure_id: str  # 手办 ID
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    reply: str  # 回复文本
    emotion: Emotion  # 情绪类型
    role_emotion: str = "neutral"  # 角色情绪
    style: str = ""  # 风格


class DialogStreamChunk(BaseModel):
    """对话流式 chunk 模型
    
    用于流式返回对话结果。
    """
    figure_id: str  # 手办 ID
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    segment_index: int  # 片段索引
    text: str  # 文本内容
    is_final: bool = False  # 是否为最终结果


class TtsResult(BaseModel):
    """TTS 结果模型
    
    用于返回 TTS 合成的结果。
    """
    figure_id: str  # 手办 ID
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    text: str  # 文本内容
    audio_url: str | None = None  # 音频 URL


class TtsSegment(BaseModel):
    """TTS 片段模型
    
    用于返回 TTS 合成的片段。
    """
    figure_id: str  # 手办 ID
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    segment_index: int  # 片段索引
    text: str  # 文本内容
    audio_url: str | None = None  # 音频 URL
    duration_ms: int = 0  # 时长（毫秒），mock 阶段为 0
    mouth_open_level: float = 0.0  # 嘴巴张开程度，预留 viseme


class ExpressionState(BaseModel):
    """表情状态模型
    
    用于控制手办的表情。
    """
    figure_id: str  # 手办 ID
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    expression: Expression  # 表情类型
    emotion: Emotion  # 情绪类型


class SpeakingStateMsg(BaseModel):
    """说话状态消息模型
    
    用于通知手办的说话状态。
    """
    figure_id: str  # 手办 ID
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    state: SpeakingState  # 说话状态


class VisemeEvent(BaseModel):
    """口型事件模型
    
    用于控制手办的口型。
    """
    figure_id: str  # 手办 ID
    user_id: str | None = None  # 用户 ID
    session_id: str | None = None  # 会话 ID
    mouth_open_level: float  # 嘴巴张开程度，0.0 ~ 1.0
    phoneme: str = ""  # 音素，预留
