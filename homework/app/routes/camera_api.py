"""HTTP API: photo upload → FER+ emotion (optional MQTT broadcast)."""
from __future__ import annotations

import base64

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.face_emotion_engine import get_face_emotion_engine

router = APIRouter(prefix="/api/camera", tags=["camera"])

_MAX_IMAGE_BYTES = 12 * 1024 * 1024  # 12 MB


class CameraFrameBody(BaseModel):
    image: str = Field(..., description="JPEG/PNG base64 (with or without data: URL prefix)")


def _decode_image_b64(image: str) -> bytes:
    raw = image.strip()
    if "," in raw and raw.lower().startswith("data:"):
        raw = raw.split(",", 1)[1]
    try:
        data = base64.b64decode(raw, validate=True)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"invalid base64 image: {e}") from e
    if len(data) < 100:
        raise HTTPException(status_code=400, detail="image too small")
    if len(data) > _MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="image too large (max 12MB)")
    return data


async def _analyze_image_bytes(image_bytes: bytes, *, source: str, mirror: bool) -> dict:
    engine = get_face_emotion_engine()
    await engine.ensure_ready()
    payload, published = await engine.analyze_jpeg(
        image_bytes, source=source, mirror=mirror
    )
    if not payload.get("ok"):
        raise HTTPException(status_code=422, detail=payload.get("error", "analyze failed"))
    return {**payload, "published": published}


@router.post("/photo")
async def analyze_photo(body: CameraFrameBody) -> dict:
    """
    Analyze a single uploaded photo (no live camera / no MQTT start required).
    Uses DeepFace (default) or FER+ ONNX on the server.
    """
    image_bytes = _decode_image_b64(body.image)
    return await _analyze_image_bytes(image_bytes, source="photo", mirror=False)


@router.post("/frame")
async def upload_camera_frame(body: CameraFrameBody) -> dict:
    """Legacy live-camera frame endpoint (requires browser MQTT session)."""
    engine = get_face_emotion_engine()
    if not engine.browser_active:
        raise HTTPException(
            status_code=409,
            detail="Live camera mode is off. Use POST /api/camera/photo instead.",
        )
    image_bytes = _decode_image_b64(body.image)
    return await _analyze_image_bytes(image_bytes, source="browser", mirror=True)
