"""枚举类型定义模块

该模块定义了应用中使用的各种枚举类型，包括情绪、表情和说话状态。
"""
from enum import Enum


class Emotion(str, Enum):
    """情绪枚举
    
    定义了应用中支持的情绪类型，用于情感分析和响应生成。
    """
    HAPPY = "happy"      # 开心
    SAD = "sad"          # 悲伤
    ANGRY = "angry"      # 愤怒
    SURPRISED = "surprised"  # 惊讶
    NEUTRAL = "neutral"  # 中性
    SHY = "shy"          # 害羞
    ANXIOUS = "anxious"  # 焦虑


class Expression(str, Enum):
    """表情枚举
    
    定义了应用中支持的表情类型，用于手办的表情展示。
    """
    SMILE = "smile"                # 微笑
    FROWN = "frown"                # 皱眉
    WIDE_EYES = "wide_eyes"        # 睁大眼
    NEUTRAL = "neutral"            # 中性表情
    BLUSH = "blush"                # 脸红
    WORRIED = "worried"            # 担忧
    # 流式对话状态表情
    LISTENING = "listening"        # 倾听中
    THINKING = "thinking"          # 思考中
    SPEAKING_HAPPY = "speaking_happy"  # 开心地说话
    SPEAKING_SAD = "speaking_sad"      # 悲伤地说话
    SPEAKING_NEUTRAL = "speaking_neutral"  # 中性地说话


class SpeakingState(str, Enum):
    """说话状态枚举
    
    定义了应用中手办的状态，用于状态机管理。
    """
    SLEEPING = "sleeping"   # 待唤醒状态
    IDLE = "idle"           # 空闲状态
    LISTENING = "listening" # 倾听状态
    THINKING = "thinking"   # 思考状态
    SPEAKING = "speaking"   # 说话状态
