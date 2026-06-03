import asyncio
import sys
sys.path.insert(0, ".")

from dotenv import load_dotenv
load_dotenv()

from app.logger import setup_logger
setup_logger()

from app.services.emotion_service import detect_emotion

TEXTS = [
    "我今天真的很难过。",
    "你真烦，我现在有点生气。",
    "嘿嘿，今天超开心！",
    "你突然夸我，我有点害羞。",
]


async def main():
    for text in TEXTS:
        print("\n" + "=" * 60)
        print("input     :", text)
        result = await detect_emotion(figure_id="figure01", text=text)
        print("result    :", result)
        print("emotion   :", result.emotion)
        print("confidence:", result.confidence)
        print("role_style:", result.role_style)


if __name__ == "__main__":
    asyncio.run(main())
