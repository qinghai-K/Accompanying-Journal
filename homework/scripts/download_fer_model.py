"""Download FER+ ONNX model (tries GitHub / hf-mirror / HuggingFace)."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.config import settings
from main.face_emotion.ferplus_onnx import ensure_ferplus_model


def main() -> None:
    path = ensure_ferplus_model(
        timeout_s=120.0,
        insecure_ssl=bool(settings.CAMERA_MODEL_INSECURE_SSL),
    )
    print(f"OK: {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
