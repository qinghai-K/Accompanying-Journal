"""
声音复刻 / Voice Enrollment（Qwen 版）

官方接口：POST https://dashscope.aliyuncs.com/api/v1/services/audio/tts/customization
  - model: "qwen-voice-enrollment"（固定值）
  - input.action: "create"
  - input.target_model: 必须与后续 TTS/VC 合成模型一致（qwen3-tts-vc-realtime-2026-01-15）
  - input.audio.data: base64 data URI（单个参考音频）
  - 返回 output.voice（即 voice_id）
"""
import base64
import json
import mimetypes
import time
from pathlib import Path
import httpx
from loguru import logger
from app.config import settings

_SUPPORTED_EXTS = {".wav", ".mp3", ".m4a", ".flac"}
_ENROLLMENT_URL = "https://dashscope.aliyuncs.com/api/v1/services/audio/tts/customization"


def _profile_path(character: str) -> Path:
    return Path(settings.VOICE_PROFILE_STORE_DIR) / character / "voice_profile.json"


def load_voice_profile(character: str) -> dict | None:
    path = _profile_path(character)
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("voice_id"):
            return data
    except Exception:
        pass
    return None


def save_voice_profile(character: str, profile: dict) -> None:
    path = _profile_path(character)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(profile, ensure_ascii=False, indent=2), encoding="utf-8")


def _find_audio_files(audio_dir: str) -> list[Path]:
    d = Path(audio_dir)
    if not d.exists():
        return []
    return sorted(f for f in d.iterdir() if f.is_file() and f.suffix.lower() in _SUPPORTED_EXTS)


def _to_data_uri(file_path: Path) -> str:
    mime = mimetypes.guess_type(str(file_path))[0] or "audio/mpeg"
    b64 = base64.b64encode(file_path.read_bytes()).decode()
    return f"data:{mime};base64,{b64}"


async def enroll_voice(
    character: str,
    audio_dir: str,
    force_rebuild: bool = False,
) -> dict:
    if not force_rebuild:
        cached = load_voice_profile(character)
        if cached:
            logger.info(f"[VoiceEnrollment] using cached profile | character={character} voice_id={cached['voice_id']}")
            return cached

    logger.info(f"[VoiceEnrollment] loading reference audios from {audio_dir}")
    files = _find_audio_files(audio_dir)
    if not files:
        raise RuntimeError(f"no valid audio files found in {audio_dir}")

    ref_file = files[0]
    logger.info(f"[VoiceEnrollment] found {len(files)} valid audio files, using: {ref_file.name}")

    target_model = settings.QWEN_TTS_VC_MODEL
    logger.info(f"[VoiceEnrollment] creating voice | provider=qwen-voice-enrollment | target_model={target_model}")

    payload = {
        "model": "qwen-voice-enrollment",
        "input": {
            "action": "create",
            "target_model": target_model,
            "preferred_name": character.lower()[:10],
            "audio": {"data": _to_data_uri(ref_file)},
        },
    }
    headers = {
        "Authorization": f"Bearer {settings.QWEN_API_KEY}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(_ENROLLMENT_URL, json=payload, headers=headers)

    if resp.status_code != 200:
        raise RuntimeError(f"enrollment failed: {resp.status_code} {resp.text[:200]}")

    try:
        voice_id = resp.json()["output"]["voice"]
    except (KeyError, ValueError) as e:
        raise RuntimeError(f"enrollment response parse error: {e} | body={resp.text[:200]}")

    profile = {
        "provider": "qwen",
        "character": character,
        "voice_id": voice_id,
        "target_model": target_model,
        "source_audio_dir": audio_dir,
        "source_audio_file": ref_file.name,
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
    }
    save_voice_profile(character, profile)
    logger.info(f"[VoiceEnrollment] success | character={character} voice_id={voice_id}")
    return profile


async def get_or_enroll(
    character: str | None = None,
    audio_dir: str | None = None,
    force_rebuild: bool | None = None,
) -> dict:
    character = character or settings.ACTIVE_CHARACTER
    return await enroll_voice(
        character=character,
        audio_dir=audio_dir or settings.VOICE_REFERENCE_AUDIO_DIR,
        force_rebuild=force_rebuild if force_rebuild is not None else settings.VOICE_ENROLLMENT_REBUILD,
    )
