"""
独立测试：麦克风 -> 实时 ASR -> 打印识别结果

不依赖 MQTT / Orchestrator，直接验证麦克风采集和 ASR 链路。

用法：
  python test_mic_asr.py
  python test_mic_asr.py --seconds 30   # 运行 30 秒后退出
"""
import asyncio
import sys
sys.path.insert(0, ".")

from dotenv import load_dotenv
load_dotenv()

from app.logger import setup_logger
from app.config import settings


async def test(run_seconds: int = 60):
    setup_logger()

    if not settings.QWEN_API_KEY:
        print("[test] ERROR: QWEN_API_KEY not set in .env")
        return

    queue: asyncio.Queue = asyncio.Queue()
    loop = asyncio.get_event_loop()

    from app.integrations.mic_asr import MicASR
    mic = MicASR(loop, queue)
    mic.start()
    print(f"[test] mic started, speak now (running {run_seconds}s)...")

    async def consume():
        while True:
            item = await queue.get()
            if isinstance(item, str):
                text = item
                speaker = None
            else:
                text = (item or {}).get("text", "")
                speaker = (item or {}).get("speaker_embedding")
            print(f"[test] RECOGNIZED: {text!r} embedding={'yes' if speaker else 'no'}")

    consumer = asyncio.create_task(consume())

    # 轮询：超时 或 fatal error 时退出
    elapsed = 0.0
    while elapsed < run_seconds:
        await asyncio.sleep(0.5)
        elapsed += 0.5
        if mic.is_fatal:
            print("[test] stopped due to fatal ASR error")
            break

    mic.stop()
    consumer.cancel()
    try:
        await consumer
    except asyncio.CancelledError:
        pass
    print("[test] done")


if __name__ == "__main__":
    seconds = 60
    if "--seconds" in sys.argv:
        idx = sys.argv.index("--seconds")
        seconds = int(sys.argv[idx + 1])
    try:
        asyncio.run(test(seconds))
    except KeyboardInterrupt:
        print("\n[test] interrupted")

