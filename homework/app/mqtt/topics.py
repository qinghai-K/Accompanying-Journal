"""
MQTT 主题定义模块。

定义应用中使用的 MQTT topics（服务端与客户端约定）。
"""
from app.config import settings

BASE = f"figure/{settings.FIGURE_ID}"

INPUT_TEXT = f"{BASE}/input/text"
INPUT_AUDIO = f"{BASE}/input/audio"  # 音频文件路径输入

EMOTION_USER = f"{BASE}/emotion/user"
EMOTION_FACE = f"{BASE}/emotion/face"
EMOTION_VALUE_FACE = f"{BASE}/emotion/value/face"

# Webcam face emotion (FER+ via CameraEmotionService)
CAMERA_CONTROL = f"{BASE}/camera/control"
CAMERA_STATE = f"{BASE}/camera/state"


def emotion_broadcast_topic(room_id: str) -> str:
    """
    Room-scoped emotion broadcast. Call only with server-sanitized room_id.
    Subscribers: figure/{FIGURE_ID}/room/{room_id}/emotion/broadcast
    """
    return f"{BASE}/room/{room_id}/emotion/broadcast"

DIALOG_FINAL = f"{BASE}/dialog/final"
DIALOG_STREAM = f"{BASE}/dialog/stream"  # 流式文本分段
TTS_FINAL = f"{BASE}/tts/final"
TTS_SEGMENT = f"{BASE}/tts/segment"  # 流式 TTS 分段
EXPRESSION_STATE = f"{BASE}/expression/state"
EXPRESSION_VISEME = f"{BASE}/expression/viseme"  # 口型事件（预留）
SYSTEM_STATE = f"{BASE}/system/state"
SPEAKING_STATE = f"{BASE}/speaking/state"  # thinking/speaking/idle
SPEAKER_IDENTIFIED = f"{BASE}/speaker/identified"  # 说话人识别（预留/扩展）

# ── Room / Presence / Comfort (MQTT-only features) ──────────────────────────

ROOM_JOIN = f"{BASE}/room/join"
ROOM_LEAVE = f"{BASE}/room/leave"
COMFORT_SEND = f"{BASE}/comfort/send"
EMOTION_HISTORY_GET = f"{BASE}/emotion/history/get"
EMOTION_HISTORY_RESPONSE = f"{BASE}/emotion/history/response"


def room_presence_topic(room_id: str) -> str:
    """Presence snapshots for one room."""
    return f"{BASE}/room/{room_id}/presence"


def comfort_message_topic(room_id: str) -> str:
    """Server broadcasts comfort messages to a room."""
    return f"{BASE}/room/{room_id}/comfort/message"


def emotion_history_response_topic(room_id: str) -> str:
    """Optional room-scoped response topic (server may also use EMOTION_HISTORY_RESPONSE)."""
    return f"{BASE}/room/{room_id}/emotion/history/response"

# ── 角色数据管理（读/写/打包/清空）──────────────────────────────────────────────

# 前端发请求：
#  - payload: {request_id, role_id/figure_id, ...}
# 后端回响应：
#  - publish 到 ROLE_DATA_RESPONSE: {request_id, ok, operation, ...}
ROLE_DATA_GET = f"{BASE}/role/data/get"  # 获取角色数据
ROLE_DATA_SET = f"{BASE}/role/data/set"  # 设置角色数据
ROLE_DATA_PACK = f"{BASE}/role/data/pack"  # 打包角色数据
ROLE_DATA_CLEAR = f"{BASE}/role/data/clear"  # 清空角色数据
ROLE_DATA_RESPONSE = f"{BASE}/role/data/response"  # 角色数据响应
