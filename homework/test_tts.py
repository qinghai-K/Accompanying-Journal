"""快速测试 qwen3-tts-flash TTS 是否正常"""
import asyncio
import sys
sys.path.insert(0, ".")

from dotenv import load_dotenv
load_dotenv()

from app.integrations.qwen_tts import synthesize

async def main():
    result = await synthesize("你好，我是小艾。")
    print("SUCCESS:", result)

asyncio.run(main())
