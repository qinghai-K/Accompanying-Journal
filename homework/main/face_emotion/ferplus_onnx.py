from __future__ import annotations

import hashlib
import os
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import List, Tuple
import ssl

import numpy as np


FERPLUS_LABELS: List[str] = [
    "neutral",
    "happiness",
    "surprise",
    "sadness",
    "anger",
    "disgust",
    "fear",
    "contempt",
]

# Try mirrors in order (HF is often blocked/timeouts in CN; GitHub onnx/models usually works).
_MODEL_URLS: List[str] = [
    "https://github.com/onnx/models/raw/main/validated/vision/body_analysis/emotion_ferplus/model/emotion-ferplus-8.onnx",
    "https://hf-mirror.com/onnxmodelzoo/emotion-ferplus-8/resolve/main/emotion-ferplus-8.onnx",
    "https://huggingface.co/onnxmodelzoo/emotion-ferplus-8/resolve/main/emotion-ferplus-8.onnx?download=true",
]
_MODEL_URL = _MODEL_URLS[0]
# As published by ONNX Model Zoo / HF mirror
_MODEL_SHA256 = "a2a2ba6a335a3b29c21acb6272f962bd3d47f84952aaffa03b60986e04efa61c"


class ModelDownloadError(RuntimeError):
    pass


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def ensure_ferplus_model(
    model_path: str | Path = "data/models/emotion-ferplus-8.onnx",
    *,
    url: str = _MODEL_URL,
    sha256: str = _MODEL_SHA256,
    timeout_s: float = 15.0,
    insecure_ssl: bool = False,
) -> Path:
    """Download FER+ ONNX model if missing, and verify sha256."""
    p = Path(model_path)
    p.parent.mkdir(parents=True, exist_ok=True)

    if p.exists():
        try:
            if sha256 and _sha256_file(p).lower() == sha256.lower():
                return p
        except Exception:
            pass
        # If checksum mismatch, re-download to be safe.
        p.unlink(missing_ok=True)  # type: ignore[arg-type]

    urls = [url] if url else list(_MODEL_URLS)
    if url and url not in urls:
        urls = [url, *list(_MODEL_URLS)]

    tmp = p.with_suffix(p.suffix + ".tmp")
    last_err: Exception | None = None
    ctx = ssl._create_unverified_context() if insecure_ssl else None  # nosec: optional dev fallback
    for try_url in urls:
        try:
            with urllib.request.urlopen(try_url, timeout=timeout_s, context=ctx) as r:  # nosec
                with tmp.open("wb") as f:
                    while True:
                        chunk = r.read(1024 * 1024)
                        if not chunk:
                            break
                        f.write(chunk)
            last_err = None
            break
        except Exception as e:
            last_err = e
            tmp.unlink(missing_ok=True)  # type: ignore[arg-type]
    if last_err is not None:
        raise ModelDownloadError(
            f"模型下载失败（已尝试 {len(urls)} 个镜像）：{last_err}"
        ) from last_err

    if sha256:
        got = _sha256_file(tmp).lower()
        if got != sha256.lower():
            tmp.unlink(missing_ok=True)  # type: ignore[arg-type]
            raise ModelDownloadError(f"模型校验失败：sha256={got}（期望 {sha256}）")

    os.replace(tmp, p)
    return p


def softmax(x: np.ndarray) -> np.ndarray:
    x = x.astype(np.float32)
    x = x - np.max(x)
    e = np.exp(x)
    return e / (np.sum(e) + 1e-9)


@dataclass(frozen=True)
class FerplusResult:
    dominant: str
    confidence: float
    scores: dict


class FerplusOnnx:
    """FER+ emotion model runner (onnxruntime)."""

    def __init__(self, model_path: str | Path):
        try:
            import onnxruntime as ort  # type: ignore
        except Exception as e:  # pragma: no cover
            raise RuntimeError("未检测到 onnxruntime。请先安装：pip install onnxruntime") from e

        self._ort = ort
        self._session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
        self._input_name = self._session.get_inputs()[0].name

    def _infer(self, tensor: np.ndarray) -> FerplusResult:
        out = self._session.run(None, {self._input_name: tensor})
        logits = np.array(out[0]).reshape(-1)
        probs = softmax(logits)
        idx = int(np.argmax(probs))
        dominant = FERPLUS_LABELS[idx]
        conf = float(probs[idx])
        scores = {FERPLUS_LABELS[i]: float(probs[i]) for i in range(len(FERPLUS_LABELS))}
        return FerplusResult(dominant=dominant, confidence=conf, scores=scores)

    def predict_gray64(self, face_gray_64x64: np.ndarray) -> FerplusResult:
        """Input: uint8/float gray image shape (64,64). Tries two normalizations, picks best."""
        img = face_gray_64x64
        if img.shape != (64, 64):
            raise ValueError(f"expect (64,64) gray face, got {img.shape}")

        x = img.astype(np.float32)
        candidates: list[FerplusResult] = []

        t1 = ((x / 255.0) - 0.5) * 2.0
        candidates.append(self._infer(t1.reshape(1, 1, 64, 64)))

        t2 = (x - 128.0) / 128.0
        candidates.append(self._infer(t2.reshape(1, 1, 64, 64)))

        def _rank(r: FerplusResult) -> float:
            happy = r.scores.get("happiness", 0.0)
            if r.dominant != "neutral":
                return r.confidence + 0.05
            return r.confidence * 0.85 + happy * 0.5

        non_neutral = [c for c in candidates if c.dominant != "neutral"]
        pool = non_neutral if non_neutral else candidates
        return max(pool, key=_rank)

