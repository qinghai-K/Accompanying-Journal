"""数据库CRUD操作模块

该模块提供了对数据库的增删改查操作，分为短期记忆和长期记忆两部分。
所有操作都是同步的，由 memory_service 用 asyncio.to_thread 包装后在异步环境中使用。
"""
from datetime import datetime, timezone
import json
from sqlalchemy.orm import Session
from app.db.tables import (
    ShortTermMemory,
    LongTermMemory,
    VoiceProfile,
    VoiceSample,
    RoleData,
    RoleDataHistory,
    EmotionSharePreference,
    EmotionBroadcastLog,
)


# ── 短期记忆 ──────────────────────────────────────────────

def add_short_term(db: Session, session_id: str, role: str, text: str, emotion: str = "neutral"):
    """添加短期记忆（对话历史）
    
    Args:
        db: 数据库会话
        session_id: 会话 ID
        role: 角色，"user" 或 "assistant"
        text: 对话内容
        emotion: 情绪标签，默认为 "neutral"
    """
    row = ShortTermMemory(session_id=session_id, role=role, text=text, emotion=emotion)
    db.add(row)
    db.commit()


def get_recent_turns(db: Session, session_id: str, n: int = 10) -> list[ShortTermMemory]:
    """获取最近的对话轮次

    Args:
        db: 数据库会话
        session_id: 会话 ID
        n: 返回的最大记录数，默认为 10

    Returns:
        按时间正序排列的对话历史列表
    """
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return (
        db.query(ShortTermMemory)
        .filter(ShortTermMemory.session_id == session_id,
                ShortTermMemory.created_at >= today_start)
        .order_by(ShortTermMemory.created_at.desc())
        .limit(n)
        .all()[::-1]  # 返回正序
    )


def clear_short_term(db: Session, session_id: str) -> int:
    """清空指定会话的短期记忆
    
    Args:
        db: 数据库会话
        session_id: 会话 ID
    
    Returns:
        删除的记录数
    """
    count = db.query(ShortTermMemory).filter(ShortTermMemory.session_id == session_id).delete()
    db.commit()
    return count


# ── 长期记忆 ──────────────────────────────────────────────

def upsert_long_term(db: Session, user_id: str, key: str, value: str,
                     type: str = "fact", confidence: float = 0.8):
    """更新或插入长期记忆
    
    Args:
        db: 数据库会话
        user_id: 用户 ID
        key: 记忆键
        value: 记忆值
        type: 记忆类型，默认为 "fact"
        confidence: 置信度，默认为 0.8
    """
    row = db.query(LongTermMemory).filter_by(user_id=user_id, key=key).first()
    if row:
        # 如果记录存在，更新值和置信度
        row.value = value
        row.confidence = confidence
        row.updated_at = datetime.now(timezone.utc)
    else:
        # 如果记录不存在，创建新记录
        row = LongTermMemory(user_id=user_id, key=key, value=value,
                             type=type, confidence=confidence)
        db.add(row)
    db.commit()


def get_long_term(db: Session, user_id: str, min_confidence: float = 0.6,
                  limit: int = 10) -> list[LongTermMemory]:
    """获取长期记忆
    
    Args:
        db: 数据库会话
        user_id: 用户 ID
        min_confidence: 最小置信度，默认为 0.6
        limit: 返回的最大记录数，默认为 10
    
    Returns:
        按置信度和更新时间降序排列的长期记忆列表
    """
    return (
        db.query(LongTermMemory)
        .filter(LongTermMemory.user_id == user_id,
                LongTermMemory.confidence >= min_confidence)
        .order_by(LongTermMemory.confidence.desc(), LongTermMemory.updated_at.desc())
        .limit(limit)
        .all()
    )


# ── 声纹（说话人）─────────────────────────────────────────────


def list_voice_profiles(db: Session) -> list[VoiceProfile]:
    return (
        db.query(VoiceProfile)
        .order_by(VoiceProfile.updated_at.desc())
        .all()
    )


def get_voice_profile_by_speaker_id(db: Session, speaker_id: str) -> VoiceProfile | None:
    return db.query(VoiceProfile).filter_by(speaker_id=speaker_id).first()


def create_voice_profile(db: Session, speaker_id: str, name: str, embedding_json: str) -> VoiceProfile:
    row = VoiceProfile(speaker_id=speaker_id, name=name, embedding=embedding_json, sample_count=1)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def update_voice_profile_embedding(db: Session, speaker_id: str, embedding_json: str, sample_count: int) -> None:
    row = db.query(VoiceProfile).filter_by(speaker_id=speaker_id).first()
    if not row:
        return
    row.embedding = embedding_json
    row.sample_count = sample_count
    row.updated_at = datetime.now(timezone.utc)
    db.commit()


def add_voice_sample(db: Session, speaker_id: str, text: str, duration_ms: int, embedding_json: str) -> None:
    row = VoiceSample(speaker_id=speaker_id, text=text, duration_ms=duration_ms, embedding=embedding_json)
    db.add(row)
    db.commit()


# ── 角色数据（当前值 + 历史快照） ──────────────────────────────────────────────


def _json_dumps(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def _json_loads(data_json: str) -> dict:
    try:
        data = json.loads(data_json or "{}")
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def get_role(db: Session, figure_id: str) -> RoleData | None:
    return db.query(RoleData).filter(RoleData.figure_id == figure_id).first()


def get_role_current(db: Session, figure_id: str) -> tuple[dict, int] | None:
    row = get_role(db, figure_id)
    if not row:
        return None
    return _json_loads(row.data_json), row.current_version


def get_role_history(db: Session, figure_id: str, limit: int | None = None) -> list[RoleDataHistory]:
    q = (
        db.query(RoleDataHistory)
        .filter(RoleDataHistory.figure_id == figure_id)
        .order_by(RoleDataHistory.version.asc())
    )
    if limit is not None:
        q = q.limit(limit)
    return q.all()


def _create_role_with_history(db: Session, figure_id: str, data: dict,
                               op_type: str, reason: str = "") -> RoleData:
    now = datetime.now(timezone.utc)
    data_json = _json_dumps(data)
    row = RoleData(
        figure_id=figure_id,
        current_version=1,
        data_json=data_json,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    hist = RoleDataHistory(
        figure_id=figure_id,
        version=1,
        op_type=op_type,
        reason=reason,
        data_json=data_json,
        created_at=now,
    )
    db.add(hist)
    db.commit()
    return row


def set_role_data(db: Session, figure_id: str, data: dict, reason: str = "") -> tuple[dict, int]:
    """
    写入角色当前数据，并追加历史快照。
    返回 (当前数据 dict, 新 version)。
    """
    existing = get_role(db, figure_id)
    data_json = _json_dumps(data)
    if not existing:
        _create_role_with_history(db, figure_id, data, op_type="init", reason=reason)
        return data, 1

    new_version = existing.current_version + 1
    existing.data_json = data_json
    existing.current_version = new_version
    existing.updated_at = datetime.now(timezone.utc)

    db.add(
        RoleDataHistory(
            figure_id=figure_id,
            version=new_version,
            op_type="set",
            reason=reason,
            data_json=data_json,
            created_at=datetime.now(timezone.utc),
        )
    )
    db.commit()
    return data, new_version


def clear_role_data(db: Session, figure_id: str, data: dict, mode: str = "soft",
                     reason: str = "") -> tuple[dict, int]:
    """
    清空/重置角色数据。
    mode:
      - soft: 保留历史，只追加 clear_soft 快照
      - hard: 删除历史并重置，version=1
    """
    if mode not in ("soft", "hard"):
        mode = "soft"

    if mode == "hard":
        db.query(RoleDataHistory).filter(RoleDataHistory.figure_id == figure_id).delete()
        existing = get_role(db, figure_id)
        data_json = _json_dumps(data)
        if not existing:
            _create_role_with_history(db, figure_id, data, op_type="clear_hard", reason=reason)
            return data, 1
        existing.data_json = data_json
        existing.current_version = 1
        existing.updated_at = datetime.now(timezone.utc)
        db.add(
            RoleDataHistory(
                figure_id=figure_id,
                version=1,
                op_type="clear_hard",
                reason=reason,
                data_json=data_json,
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
        return data, 1

    # soft
    existing = get_role(db, figure_id)
    if not existing:
        _create_role_with_history(db, figure_id, data, op_type="clear_soft", reason=reason)
        return data, 1

    new_version = existing.current_version + 1
    data_json = _json_dumps(data)
    existing.data_json = data_json
    existing.current_version = new_version
    existing.updated_at = datetime.now(timezone.utc)
    db.add(
        RoleDataHistory(
            figure_id=figure_id,
            version=new_version,
            op_type="clear_soft",
            reason=reason,
            data_json=data_json,
            created_at=datetime.now(timezone.utc),
        )
    )
    db.commit()
    return data, new_version


# ── 情绪广播偏好（服务端持久化）─────────────────────────────────────────────


def get_emotion_share_pref(db: Session, user_id: str, figure_id: str) -> EmotionSharePreference | None:
    return (
        db.query(EmotionSharePreference)
        .filter(
            EmotionSharePreference.user_id == user_id,
            EmotionSharePreference.figure_id == figure_id,
        )
        .first()
    )


def upsert_emotion_share_pref(
    db: Session,
    user_id: str,
    figure_id: str,
    *,
    share_default: bool,
    default_room_id: str | None,
    anonymous_default: bool,
) -> None:
    now = datetime.now(timezone.utc)
    row = get_emotion_share_pref(db, user_id, figure_id)
    if row:
        row.share_default = 1 if share_default else 0
        row.default_room_id = default_room_id
        row.anonymous_default = 1 if anonymous_default else 0
        row.updated_at = now
    else:
        db.add(
            EmotionSharePreference(
                user_id=user_id,
                figure_id=figure_id,
                share_default=1 if share_default else 0,
                default_room_id=default_room_id,
                anonymous_default=1 if anonymous_default else 0,
                updated_at=now,
            )
        )
    db.commit()


# ── 房间情绪广播日志（用于历史查询）─────────────────────────────────────────────


def add_emotion_broadcast_log(
    db: Session,
    figure_id: str,
    room_id: str,
    *,
    user_id: str | None,
    session_id: str | None,
    emotion: str,
    confidence: float,
    anonymous: bool,
    source_text: str,
) -> None:
    row = EmotionBroadcastLog(
        figure_id=figure_id,
        room_id=room_id,
        user_id=user_id,
        session_id=session_id,
        emotion=emotion,
        confidence=confidence,
        anonymous=1 if anonymous else 0,
        source_text=source_text or "",
    )
    db.add(row)
    db.commit()


def get_recent_emotion_broadcasts(db: Session, figure_id: str, room_id: str, limit: int = 20) -> list[EmotionBroadcastLog]:
    lim = max(1, min(int(limit or 20), 200))
    return (
        db.query(EmotionBroadcastLog)
        .filter(EmotionBroadcastLog.figure_id == figure_id, EmotionBroadcastLog.room_id == room_id)
        .order_by(EmotionBroadcastLog.created_at.desc(), EmotionBroadcastLog.id.desc())
        .limit(lim)
        .all()
    )
