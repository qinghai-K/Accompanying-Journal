"""
测试音频输入链路：音频文件 → ASR → 情绪识别 → LLM → TTS

运行前提：
  - 已配置 .env（QWEN_API_KEY、DOUBAO_API_KEY、DOUBAO_MODEL）
  - Mosquitto 可选：未连接时 MQTT publish 会打 warning 日志但不崩溃

用法：
  python test_audio_input.py [音频文件路径]
"""
import asyncio
import sys
sys.path.insert(0, ".")

from dotenv import load_dotenv
load_dotenv()

from app.services.orchestrator import Orchestrator
from app.mqtt.client import MQTTClient
from app.config import settings


async def test():
    audio_path = sys.argv[1] if len(sys.argv) > 1 else "data/audio/cbdc3e914ee7.mp3"

    mqtt = MQTTClient()

    # 尝试连接 MQTT broker（可选，失败时继续运行）
    try:
        await asyncio.wait_for(mqtt.connect(), timeout=3.0)
        print(f"[test] MQTT connected to {settings.MQTT_HOST}:{settings.MQTT_PORT}")
    except Exception as e:
        print(f"[test] MQTT not available ({e}), publish will be skipped")

    orch = Orchestrator(mqtt)
    await orch.handle_audio_input("figure01", audio_path)
    print("[test] done")


if __name__ == "__main__":
    asyncio.run(test())
