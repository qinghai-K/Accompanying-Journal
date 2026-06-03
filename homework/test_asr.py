"""
测试 Qwen ASR（qwen3-asr-flash）
用法：
    python test_asr.py <音频文件路径>
    python test_asr.py data/audio/xxxx.mp3
"""
import asyncio
import sys
sys.path.insert(0, ".")

from dotenv import load_dotenv
load_dotenv()

from app.integrations.qwen_asr import recognize


async def main():
    if len(sys.argv) < 2:
        print("用法: python test_asr.py <音频文件路径>")
        sys.exit(1)

    file_path = sys.argv[1]
    print(f"[test_asr] 识别文件: {file_path}")

    result = await recognize(file_path)
    print(f"\n识别文本: {result['text']}")
    print(f"语言:     {result['language']}")
    print(f"音频时长: {result['duration_s']}s")
    print(f"用量:     {result['usage']}")


asyncio.run(main())
