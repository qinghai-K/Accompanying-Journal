"""应用主入口模块

该模块是 AI Figure 应用的主入口点，负责初始化各个组件并启动应用的主要服务。
"""
import asyncio
import signal
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.logger import setup_logger
from app.config import settings
from app.db.database import init_db
from app.mqtt.client import MQTTClient
from app.mqtt import topics
from app.services.orchestrator import Orchestrator
from app.services.room_presence_service import RoomPresenceService
from app.services.comfort_service import ComfortService
from app.services.emotion_history_service import EmotionHistoryService
from app.services.role_data_service import RoleDataMQTTService
from app.services.wake_word_service import create_wake_service
from app.services.mic_service import MicService
from app.auth import router as auth_router
from app.routes.camera_api import router as camera_api_router
from app.services.camera_control_service import CameraControlService
from loguru import logger

app = FastAPI(title="AI Figure API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router)
app.include_router(camera_api_router)

_FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
if _FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(_FRONTEND_DIR), html=True), name="frontend")

async def main():
    """应用主函数
    
    执行以下操作：
    1. 初始化日志系统
    2. 初始化数据库
    3. 创建并初始化各个服务组件
    4. 启动服务
    5. 运行主循环
    6. 处理优雅退出
    """
    # 初始化日志系统
    setup_logger()
    logger.info("AI Figure backend starting...")
    
    # 初始化数据库
    init_db()
    logger.info("Database initialized.")

    # 创建服务组件
    mqtt = MQTTClient()  # MQTT 客户端
    wake = create_wake_service()  # 唤醒词服务
    orchestrator = Orchestrator(mqtt, wake_service=wake)  # 服务协调器
    # 角色数据（给前端：读/写/打包/清空）通过 MQTT 调用
    RoleDataMQTTService(mqtt)
    # Room/presence + comfort relay + emotion history query
    RoomPresenceService(mqtt)
    ComfortService(mqtt)
    EmotionHistoryService(mqtt)
    # 摄像头表情识别（可选依赖 opencv/onnx；可由 MQTT 或 .env 启动）
    camera_emotion = None
    try:
        from app.services.camera_emotion_service import CameraEmotionService
        from app.services.face_emotion_engine import init_face_emotion_engine

        face_engine = init_face_emotion_engine(mqtt)
        camera_emotion = CameraEmotionService(mqtt, face_engine)
        CameraControlService(mqtt, camera_emotion, face_engine)
    except Exception as e:
        logger.warning(f"[Main] CameraEmotionService unavailable: {e}")
    mic = MicService(orchestrator)  # 麦克风服务
    orchestrator.set_mic_service(mic)  # 将麦克风服务注入到协调器

    #web服务器异步启动
    config = uvicorn.Config(app, host="0.0.0.0", port=8000, log_level="info")
    server = uvicorn.Server(config)
    server_task = asyncio.create_task(server.serve())

    # 启动服务
    await mqtt.connect()  # 连接 MQTT 服务器
    await wake.start()  # 启动唤醒词服务

    # 如果启用了摄像头表情识别，则启动服务
    if settings.CAMERA_EMOTION_ENABLED and camera_emotion is not None:
        from app.services.face_emotion_engine import get_face_emotion_engine

        await get_face_emotion_engine().ensure_ready()
        if settings.CAMERA_USE_BROWSER:
            get_face_emotion_engine().begin_browser_session()
        if settings.CAMERA_USE_LOCAL_WEBCAM:
            await camera_emotion.start()
        await mqtt.publish(
            topics.CAMERA_STATE,
            {
                "figure_id": settings.FIGURE_ID,
                "running": True,
                "detail": "FER+ ready (photo upload; live camera optional)",
                "photo_mode": True,
            },
        )

    # 如果启用了麦克风，则启动麦克风服务
    if settings.MIC_ENABLED:
        await mic.start()

    # 发布系统状态为在线
    await orchestrator.publish_system_state("online")
    logger.info(f"Listening on MQTT {settings.MQTT_HOST}:{settings.MQTT_PORT}")

    # 启动唤醒循环（驱动状态机）
    wake_loop_task = asyncio.create_task(orchestrator.run_wake_loop())

    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()
    try:
        loop.add_signal_handler(signal.SIGINT, stop_event.set)
        loop.add_signal_handler(signal.SIGTERM, stop_event.set)
    except NotImplementedError:
        pass

    try:
        await stop_event.wait()
    finally:
        wake_loop_task.cancel()
        if camera_emotion is not None:
            if settings.CAMERA_USE_BROWSER:
                try:
                    from app.services.face_emotion_engine import get_face_emotion_engine

                    get_face_emotion_engine().end_browser_session()
                except Exception:
                    pass
            await camera_emotion.stop()
        await mic.stop()
        await wake.stop()
        await orchestrator.publish_system_state("offline")
        await mqtt.disconnect()
        server.should_exit = True
        await server_task
        logger.info("Shutdown complete.")


if __name__ == "__main__":
    # 运行主函数
    asyncio.run(main())
