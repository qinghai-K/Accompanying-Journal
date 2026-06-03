"""数据库表定义模块

该模块定义了应用使用的数据库表结构，包括短期记忆和长期记忆表。
"""
from datetime import datetime, timezone
from sqlalchemy import Column, String, Float, DateTime, Text, Integer
from app.db.database import Base


def _utcnow():
    """返回带时区的 UTC 当前时间（兼容 SQLAlchemy default= 参数）。"""
    return datetime.now(timezone.utc)


class ShortTermMemory(Base):
    """短期记忆表：存储对话历史
    
    记录用户与助手之间的对话历史，用于上下文理解和对话连贯性。
    """
    __tablename__ = "short_term_memory"

    id = Column(Integer, primary_key=True, autoincrement=True)  # 主键，自增
    session_id = Column(String(64), nullable=False, index=True)  # 会话 ID，用于关联对话上下文
    role = Column(String(16), nullable=False)  # 角色："user"（用户）| "assistant"（助手）
    text = Column(Text, nullable=False)  # 对话内容
    emotion = Column(String(32), default="neutral")  # 情绪标签，默认为中性
    created_at = Column(DateTime(timezone=True), default=_utcnow)  # 创建时间，默认使用 UTC 时间


class LongTermMemory(Base):
    """长期记忆表：存储用户重要事实
    
    记录用户的重要信息，如偏好、事实和事件，用于个性化交互。
    """
    __tablename__ = "long_term_memory"

    id = Column(Integer, primary_key=True, autoincrement=True)  # 主键，自增
    user_id = Column(String(64), nullable=False, index=True)  # 用户 ID
    key = Column(String(128), nullable=False)  # 记忆键，用于标识记忆内容
    value = Column(Text, nullable=False)  # 记忆值，存储具体内容
    type = Column(String(32), default="fact")  # 记忆类型：fact（事实）| preference（偏好）| event（事件）
    confidence = Column(Float, default=0.8)  # 置信度，默认为 0.8
    created_at = Column(DateTime(timezone=True), default=_utcnow)  # 创建时间
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)  # 更新时间，自动更新


class VoiceProfile(Base):
    """语音配置表：存储说话人语音特征"""
    __tablename__ = "voice_profiles"

    id = Column(Integer, primary_key=True, autoincrement=True)  # 主键，自增
    speaker_id = Column(String(64), nullable=False, unique=True, index=True)  # 说话人 ID
    name = Column(String(128), nullable=False, default="")  # 说话人姓名
    embedding = Column(Text, nullable=False)  # 语音嵌入向量
    sample_count = Column(Integer, default=0)  # 样本数量
    created_at = Column(DateTime(timezone=True), default=_utcnow)  # 创建时间
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)  # 更新时间


class VoiceSample(Base):
    """语音样本表：存储说话人语音样本"""
    __tablename__ = "voice_samples"

    id = Column(Integer, primary_key=True, autoincrement=True)  # 主键，自增
    speaker_id = Column(String(64), nullable=False, index=True)  # 说话人 ID
    text = Column(Text, default="")  # 样本文本
    duration_ms = Column(Integer, default=0)  # 样本时长（毫秒）
    embedding = Column(Text, nullable=False)  # 语音嵌入向量
    created_at = Column(DateTime(timezone=True), default=_utcnow)  # 创建时间

# ── 角色数据（当前值 + 历史快照） ──────────────────────────────────────────────


class RoleData(Base):
    """每个 AI 角色一条当前记录（可由前端读写）。"""

    __tablename__ = "role_data"

    figure_id = Column(String(64), primary_key=True)  # 角色标识（前端传入）
    current_version = Column(Integer, default=1, nullable=False)  # 当前版本号
    data_json = Column(Text, nullable=False, default="{}")  # 当前角色配置快照（JSON）
    created_at = Column(DateTime(timezone=True), default=_utcnow)  # 创建时间
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)  # 更新时间


class RoleDataHistory(Base):
    """角色数据历史快照表（可复用：随时按 version 回放/导出）。"""

    __tablename__ = "role_data_history"

    id = Column(Integer, primary_key=True, autoincrement=True)  # 主键，自增
    figure_id = Column(String(64), nullable=False, index=True)  # 角色标识
    version = Column(Integer, nullable=False, index=True)  # 版本号
    op_type = Column(String(32), nullable=False)  # 操作类型：init | set | clear_soft | clear_hard ...
    reason = Column(String(256), nullable=False, default="")  # 操作原因
    data_json = Column(Text, nullable=False)  # 完整快照（JSON）
    created_at = Column(DateTime(timezone=True), default=_utcnow)  # 创建时间


class EmotionSharePreference(Base):
    """每用户每 figure：是否默认广播情绪、默认房间、默认匿名（服务端为准）。"""

    __tablename__ = "emotion_share_preference"

    user_id = Column(String(64), primary_key=True)  # 用户 ID
    figure_id = Column(String(64), primary_key=True)  # 角色标识
    share_default = Column(Integer, nullable=False, default=0)  # 是否默认分享情绪：0/1
    default_room_id = Column(String(64), nullable=True)  # 默认房间 ID
    anonymous_default = Column(Integer, nullable=False, default=0)  # 是否默认匿名：0/1
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)  # 更新时间


class EmotionBroadcastLog(Base):
    """房间情绪广播日志（用于历史查询）。"""

    __tablename__ = "emotion_broadcast_log"

    id = Column(Integer, primary_key=True, autoincrement=True)
    figure_id = Column(String(64), nullable=False, index=True)
    room_id = Column(String(64), nullable=False, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=True)
    emotion = Column(String(32), nullable=False)
    confidence = Column(Float, default=0.0)
    anonymous = Column(Integer, nullable=False, default=0)  # 0/1
    source_text = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=_utcnow)
