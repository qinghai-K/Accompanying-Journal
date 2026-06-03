import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.config import settings
from app.integrations.deepseek_llm import stream_deepseek_chat


async def main():
    models = [settings.DEEPSEEK_MODEL, "deepseek-v4-pro", "deepseek-reasoner"]
    seen = set()
    for model in models:
        if model in seen:
            continue
        seen.add(model)
        settings.DEEPSEEK_MODEL = model
        parts = []
        try:
            async for t in stream_deepseek_chat(
                "figure01", "你好，请用一句话回复", "neutral", [], "", "", False
            ):
                parts.append(t)
                if len("".join(parts)) > 30:
                    break
            text = "".join(parts).strip()
            if text:
                print(f"OK model={model}: {text[:100]}")
                return 0
            print(f"EMPTY model={model}")
        except Exception as e:
            print(f"FAIL model={model}: {e}")
    return 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
