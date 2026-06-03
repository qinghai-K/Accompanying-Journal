import asyncio
import json
from datetime import datetime
from loguru import logger
import numpy as np
from app.db.database import SessionLocal
from app.db import crud


def compute_embedding(pcm16le: bytes, sample_rate: int) -> list[float] | None:
    if not pcm16le:
        return None

    audio = np.frombuffer(pcm16le, dtype=np.int16).astype(np.float32) / 32768.0
    if audio.size < int(sample_rate * 0.5):
        return None

    pre_emphasis = 0.97
    audio = np.append(audio[0], audio[1:] - pre_emphasis * audio[:-1])

    frame_len = int(0.025 * sample_rate)
    frame_step = int(0.010 * sample_rate)
    if frame_len <= 0 or frame_step <= 0:
        return None

    num_frames = 1 + int((len(audio) - frame_len) / frame_step)
    if num_frames <= 0:
        return None

    idx = (np.tile(np.arange(frame_len), (num_frames, 1)) +
           np.tile(np.arange(num_frames)[:, None] * frame_step, (1, frame_len)))
    frames = audio[idx]

    frames *= np.hamming(frame_len).astype(np.float32)
    nfft = 512
    mag = np.absolute(np.fft.rfft(frames, nfft))
    pow_spec = (1.0 / nfft) * (mag ** 2)

    nfilt = 26
    low_mel = 0
    high_mel = 2595 * np.log10(1 + (sample_rate / 2) / 700)
    mel_points = np.linspace(low_mel, high_mel, nfilt + 2)
    hz_points = 700 * (10 ** (mel_points / 2595) - 1)
    bin_points = np.floor((nfft + 1) * hz_points / sample_rate).astype(int)

    fbank = np.zeros((nfilt, nfft // 2 + 1), dtype=np.float32)
    k = np.arange(nfft // 2 + 1, dtype=np.float32)
    for m in range(1, nfilt + 1):
        f_m_minus = bin_points[m - 1]
        f_m = bin_points[m]
        f_m_plus = bin_points[m + 1]
        if f_m_minus == f_m or f_m == f_m_plus:
            continue
        # 上升沿与下降沿用 np.where 向量化替代双层 Python 循环
        rise = np.where((k >= f_m_minus) & (k < f_m),
                        (k - f_m_minus) / (f_m - f_m_minus), 0.0)
        fall = np.where((k >= f_m) & (k < f_m_plus),
                        (f_m_plus - k) / (f_m_plus - f_m), 0.0)
        fbank[m - 1] = (rise + fall).astype(np.float32)

    feat = np.dot(pow_spec, fbank.T)
    feat = np.where(feat == 0, np.finfo(np.float32).eps, feat)
    log_feat = np.log(feat)

    num_ceps = 13
    n = np.arange(nfilt, dtype=np.float32)
    k = np.arange(num_ceps, dtype=np.float32)[:, None]
    dct_mat = np.cos(np.pi * k * (2 * n + 1) / (2 * nfilt)).astype(np.float32)
    mfcc = np.dot(log_feat, dct_mat.T)

    mean = mfcc.mean(axis=0)
    std = mfcc.std(axis=0)
    emb = np.concatenate([mean, std], axis=0).astype(np.float32)
    norm = np.linalg.norm(emb) + 1e-8
    emb = emb / norm
    return emb.tolist()


def _cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    denom = (np.linalg.norm(a) * np.linalg.norm(b)) + 1e-8
    return float(np.dot(a, b) / denom)


async def identify_and_log(text: str, embedding: list[float] | None,
                           duration_ms: int = 0) -> tuple[str | None, str | None, float]:
    if not embedding:
        return None, None, 0.0

    emb = np.array(embedding, dtype=np.float32)
    if emb.size == 0:
        return None, None, 0.0

    threshold = 0.78
    update_alpha = 0.15

    def _run():
        with SessionLocal() as db:
            profiles = crud.list_voice_profiles(db)
            best = None
            best_sim = -1.0
            for p in profiles:
                try:
                    p_emb = np.array(json.loads(p.embedding), dtype=np.float32)
                except Exception:
                    continue
                if p_emb.size != emb.size:
                    continue
                sim = _cosine_sim(emb, p_emb)
                if sim > best_sim:
                    best_sim = sim
                    best = p

            if best is None or best_sim < threshold:
                n = len(profiles) + 1
                speaker_id = f"spk_{n:04d}"
                name = f"用户{n}"
                crud.create_voice_profile(db, speaker_id, name, json.dumps(embedding, ensure_ascii=False))
                crud.add_voice_sample(db, speaker_id, text, duration_ms, json.dumps(embedding, ensure_ascii=False))
                return speaker_id, name, 1.0

            speaker_id = best.speaker_id
            name = best.name or speaker_id
            try:
                old = np.array(json.loads(best.embedding), dtype=np.float32)
            except Exception:
                old = emb
            blended = (1 - update_alpha) * old + update_alpha * emb
            blended = blended / (np.linalg.norm(blended) + 1e-8)
            new_count = int(best.sample_count or 0) + 1
            crud.update_voice_profile_embedding(db, speaker_id, json.dumps(blended.tolist(), ensure_ascii=False), new_count)
            crud.add_voice_sample(db, speaker_id, text, duration_ms, json.dumps(embedding, ensure_ascii=False))
            return speaker_id, name, float(best_sim)

    speaker_id, name, sim = await asyncio.to_thread(_run)
    logger.debug(f"[Speaker] identified | speaker_id={speaker_id} name={name} sim={sim:.3f} ms={duration_ms} text_len={len(text)}")
    return speaker_id, name, sim


async def list_speakers() -> list[dict]:
    def _run():
        with SessionLocal() as db:
            rows = crud.list_voice_profiles(db)
            return [
                {
                    "speaker_id": r.speaker_id,
                    "name": r.name,
                    "sample_count": int(r.sample_count or 0),
                    "updated_at": (r.updated_at or datetime.utcnow()).isoformat(),
                }
                for r in rows
            ]
    return await asyncio.to_thread(_run)
