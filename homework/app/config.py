"""配置文件模块

该模块使用 Pydantic V2 的 BaseSettings 管理应用配置，支持从 .env 文件加载环境变量。
所有配置项都有合理的默认值，可通过环境变量覆盖。
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """应用配置类
    
    包含应用所有配置项，分为多个功能模块：
    - MQTT 配置
    - 日志配置
    - 手办基础配置
    - Qwen 相关配置（情绪识别、TTS、ASR）
    - 豆包对话配置
    - 数据库配置
    - 麦克风与语音处理配置
    - 唤醒词配置
    - 状态机配置
    - TTS 音频处理配置
    """
    # 配置文件设置
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    # MQTT 配置
    MQTT_HOST: str = "localhost"  # MQTT 服务器主机地址
    MQTT_PORT: int = 1883         # MQTT 服务器端口
    MQTT_CLIENT_ID: str = "ai_figure_main"  # MQTT 客户端 ID

    # 日志配置
    LOG_LEVEL: str = "INFO"  # 日志级别：DEBUG, INFO, WARNING, ERROR, CRITICAL

    # 手办基础配置
    FIGURE_ID: str = "figure01"  # 手办唯一标识符
    FIGURE_NAME: str = "小艾"  # 手办名称
    FIGURE_PERSONA: str = "温柔、活泼、有点小傲娇，喜欢陪伴用户"  # 手办性格设定
    FIGURE_STYLE: str = "口语化、亲切、偶尔用颜文字"  # 对话风格

    # Qwen 情绪识别配置
    QWEN_API_KEY: str = ""  # Qwen API 密钥
    QWEN_BASE_URL: str = "https://dashscope.aliyuncs.com/compatible-mode/v1"  # Qwen API 基础 URL
    QWEN_MODEL: str = "qwen-turbo"  # Qwen 基础模型
    QWEN_EMOTION_MODEL: str = "qwen3.5-flash"  # 情绪识别模型

    # DeepSeek 对话配置（OpenAI 兼容，优先于 Qwen 作为对话回退）
    DEEPSEEK_API_KEY: str = ""
    DEEPSEEK_BASE_URL: str = "https://api.deepseek.com/v1"
    DEEPSEEK_MODEL: str = "deepseek-chat"

    # 豆包对话配置
    DOUBAO_API_KEY: str = ""  # 豆包 API 密钥
    DOUBAO_BASE_URL: str = "https://ark.cn-beijing.volces.com/api/v3"  # 豆包 API 基础 URL
    DOUBAO_MODEL: str = "ep-xxxxxxxx"  # 豆包 endpoint ID（必须在 .env 中配置，否则 API 请求将失败）

    # HTTP 超时配置
    API_TIMEOUT: float = 6.0  # API 请求超时时间（秒）

    # 数据库配置
    DB_URL: str = "sqlite:///data/ai_figure.db"  # 数据库连接 URL

    # TTS 提供商配置
    TTS_PROVIDER: str = "qwen_tts"  # TTS 提供商：qwen_tts（普通离线）| qwen_vc_realtime（声音复刻实时）

    # Qwen TTS（普通离线）配置
    QWEN_TTS_MODEL: str = "qwen3-tts-flash"  # TTS 模型
    QWEN_TTS_VOICE: str = "Maia"  # 语音类型
    QWEN_TTS_FORMAT: str = "mp3"  # 音频格式
    QWEN_TTS_SAMPLE_RATE: int = 22050  # 采样率

    # Qwen TTS VC Realtime（声音复刻实时合成）配置
    QWEN_TTS_VC_MODEL: str = "qwen3-tts-vc-realtime-2026-01-15"  # 声音复刻模型
    QWEN_TTS_VC_WS_URL: str = "wss://dashscope.aliyuncs.com/api-ws/v1/realtime"  # WebSocket URL

    # 角色与声音复刻配置
    ACTIVE_CHARACTER: str = "Asuka"  # 当前激活的角色
    VOICE_REFERENCE_AUDIO_DIR: str = "data/audio/Asuka/test1"  # 参考音频目录（相对于项目根目录）
    VOICE_PROFILE_STORE_DIR: str = "data/voices"  # 声音配置文件存储目录
    VOICE_ENROLLMENT_REBUILD: bool = False  # 是否强制重新注册声音配置

    # Qwen ASR（语音识别）配置
    QWEN_ASR_MODEL: str = "qwen3-asr-flash-realtime"  # ASR 模型
    QWEN_ASR_ENABLE_ITN: bool = False  # 是否启用数字/单位规范化
    QWEN_ASR_WS_URL: str = "wss://dashscope.aliyuncs.com/api-ws/v1/realtime"  # ASR WebSocket URL

    # 麦克风实时 ASR 配置
    MIC_ENABLED: bool = False  # 是否启用麦克风输入
    MIC_SAMPLE_RATE: int = 16000  # 麦克风采样率
    MIC_CHANNELS: int = 1  # 麦克风通道数
    MIC_CHUNK_MS: int = 100  # 每帧时长（毫秒）
    VAD_SILENCE_MS: int = 1500  # 静音超时时间（毫秒）
    VAD_MIN_SPEECH_MS: int = 300  # 最短有效语音时长（毫秒）
    MAX_RECORD_MS: int = 30000  # 单次最长录音时间（毫秒）
    ASR_LANGUAGE: str = ""  # ASR 识别语言：留空=自动检测 zh/en/ja/ko
    VAD_RMS_THRESHOLD: int = 500  # VAD 能量阈值（调大=更不灵敏，调小=更容易触发）

    # 离线唤醒配置
    WAKE_WORD_ENABLED: bool = True  # 是否启用唤醒词
    WAKE_WORD_BACKEND: str = "mock"  # 唤醒词后端：mock | <future: pvporcupine / openwakeword>
    WAKE_WORD_NAME: str = "你好明日香"  # 唤醒词
    WAKE_WORD_TIMEOUT_MS: int = 3000  # mock 模式下自动触发延迟（毫秒）
    WAKE_WORD_AUTO_RESET: bool = True  # 对话结束后是否自动回到待唤醒状态
    WAKE_WORD_SENSITIVITY: float = 0.5  # 唤醒词灵敏度（预留）
    WAKE_WORD_MODEL_PATH: str = ""  # 唤醒词模型路径（预留）

    # 状态机 / 语音生命周期配置
    VOICE_SILENCE_TIMEOUT_MS: int = 5000  # ASR 静音超时时间（毫秒）
    VOICE_IDLE_SLEEP_TIMEOUT_MS: int = 5000  # 唤醒后无输入超时时间（毫秒）
    MIC_AUTO_STOP_ON_SILENCE: bool = True  # 静音后是否自动停止 ASR
    ORCHESTRATOR_SLEEP_ENABLED: bool = True  # 是否启用睡眠/唤醒状态机

    # TTS 音频落盘配置
    TTS_SAVE_AUDIO: bool = False  # 是否保存 TTS 音频
    TTS_OUTPUT_DIR: str = "data/audio"  # TTS 音频输出目录
    TTS_PLAY_AUDIO: bool = False  # 是否本机实时播放 TTS 音频（调试用）

    # ── 人脸表情识别（照片上传 / 可选摄像头）──────────────────────────────────
    EMOTION_VISION_BACKEND: str = "deepface"  # deepface（推荐）| ferplus
    CAMERA_EMOTION_ENABLED: bool = False  # 是否启用摄像头表情识别
    CAMERA_USE_BROWSER: bool = True  # 使用浏览器摄像头上传帧（推荐，与前端预览一致）
    CAMERA_USE_LOCAL_WEBCAM: bool = False  # 使用本机物理摄像头循环（与浏览器模式可二选一）
    CAMERA_MIRROR_BROWSER: bool = True  # 浏览器上传帧水平镜像（前置摄像头与自拍一致）
    CAMERA_INDEX: int = 0  # 摄像头索引（0=默认）
    CAMERA_ANALYZE_FPS: float = 3.0  # 每秒分析次数（建议 1~5）
    CAMERA_PUBLISH_INTERVAL_MS: int = 200  # MQTT publish interval (ms); analysis runs every frame
    CAMERA_DETECTOR_BACKEND: str = "opencv"  # deepface detector_backend
    CAMERA_ENFORCE_DETECTION: bool = True  # 未检测到人脸时是否报错/跳过
    CAMERA_DEBUG_WINDOW: bool = False  # 是否打开 OpenCV 预览窗口（本机调试）
    CAMERA_PUBLISH_WHEN_NO_FACE: bool = True  # 没有人脸时是否也发布 neutral（便于前端状态显示）
    CAMERA_MODEL_INSECURE_SSL: bool = False  # 下载模型时跳过 SSL 校验（公司/校园网证书劫持时用）


# 创建配置实例
settings = Settings()  # 全局配置实例，应用其他模块通过导入此实例获取配置
