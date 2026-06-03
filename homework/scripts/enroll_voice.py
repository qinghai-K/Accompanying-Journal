"""
声音注册独立脚本（Qwen 版）。

用法：
  python scripts/enroll_voice.py                    # 注册当前角色（ACTIVE_CHARACTER）
  python scripts/enroll_voice.py --rebuild          # 强制重新注册
  python scripts/enroll_voice.py --character Rei    # 指定角色（需配合 --audio-dir）
  python scripts/enroll_voice.py --character Rei --audio-dir D:/ai_figure/data/audio/Rei/test1
"""
import asyncio
import sys
sys.path.insert(0, ".")

from dotenv import load_dotenv
load_dotenv()

from app.logger import setup_logger
from app.config import settings


async def main():
    setup_logger()

    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--rebuild", action="store_true", help="强制重新注册，忽略已有 profile")
    parser.add_argument("--character", default=None, help="角色名（默认取 ACTIVE_CHARACTER）")
    parser.add_argument("--audio-dir", default=None, help="参考音频目录（默认取 VOICE_REFERENCE_AUDIO_DIR）")
    args = parser.parse_args()

    character = args.character or settings.ACTIVE_CHARACTER
    audio_dir = args.audio_dir or settings.VOICE_REFERENCE_AUDIO_DIR
    rebuild = args.rebuild or settings.VOICE_ENROLLMENT_REBUILD

    from app.integrations.voice_enrollment import enroll_voice
    try:
        profile = await enroll_voice(
            character=character,
            audio_dir=audio_dir,
            force_rebuild=rebuild,
        )
        print(f"\n[enroll] SUCCESS")
        print(f"  provider         : {profile.get('provider', 'qwen')}")
        print(f"  character        : {profile['character']}")
        print(f"  voice_id         : {profile['voice_id']}")
        print(f"  target_model     : {profile['target_model']}")
        print(f"  audio_dir        : {profile['source_audio_dir']}")
        print(f"  audio_file       : {profile['source_audio_file']}")
        print(f"  created_at       : {profile['created_at']}")
    except Exception as e:
        print(f"\n[enroll] FAILED: {e}")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
