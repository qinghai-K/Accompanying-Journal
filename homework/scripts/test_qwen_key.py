import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.integrations.qwen_llm import stream_qwen_chat


async def main():
    parts = []
    try:
        async for t in stream_qwen_chat(
            "figure01", "你好，请简短回复", "neutral", [], "", "", False
        ):
            parts.append(t)
            if len("".join(parts)) > 50:
                break
        text = "".join(parts)
        if text.strip():
            print("OK:", text[:150])
            return 0
        print("FAIL: empty response")
        return 1
    except Exception as e:
        print("FAIL:", e)
        return 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
