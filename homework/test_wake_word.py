"""
测试离线唤醒服务（mock 实现）
用法：
    python test_wake_word.py          # 等待 mock 自动触发（WAKE_WORD_TIMEOUT_MS 后）
    python test_wake_word.py manual   # 立即手动触发
"""
import asyncio
import sys
sys.path.insert(0, ".")

from dotenv import load_dotenv
load_dotenv()

from app.services.wake_word_service import create_wake_service


async def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "auto"
    wake = create_wake_service()
    await wake.start()

    if mode == "manual":
        print("[test] 手动触发唤醒...")
        wake.trigger()
    else:
        print("[test] 等待 mock 自动触发唤醒（见 WAKE_WORD_TIMEOUT_MS）...")

    event = await wake.wait_for_wake()
    print(f"\n[test] 唤醒成功!")
    print(f"  triggered  = {event.triggered}")
    print(f"  wake_word  = {event.wake_word}")
    print(f"  source     = {event.source}")
    print(f"  timestamp  = {event.timestamp:.3f}")
    print(f"  is_awake   = {wake.is_awake}")

    wake.reset()
    print(f"\n[test] reset 后 is_awake = {wake.is_awake}")

    await wake.stop()


asyncio.run(main())
