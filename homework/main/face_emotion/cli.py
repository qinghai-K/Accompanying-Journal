from __future__ import annotations

import argparse
import json
import sys
from typing import Any, Dict

from main.face_emotion.deepface_adapter import DeepFaceNotInstalled, analyze_image_emotion
from main.face_emotion.emotion_value import compute_emotion_value


def _to_jsonable(obj: Any) -> Any:
    if hasattr(obj, "__dict__"):
        return obj.__dict__
    return obj


def run_image(args: argparse.Namespace) -> int:
    try:
        dominant, conf, scores, raw = analyze_image_emotion(
            args.image,
            enforce_detection=not args.no_enforce_detection,
            detector_backend=args.detector_backend,
        )
    except DeepFaceNotInstalled as e:
        print(str(e), file=sys.stderr)
        return 2
    except Exception as e:
        print(f"识别失败：{e}", file=sys.stderr)
        return 1

    res = compute_emotion_value(dominant, conf, scores)

    out: Dict[str, Any] = {
        "input": {"image": args.image},
        "dominant_emotion": res.dominant_emotion,
        "confidence": res.confidence,
        "emotion_scores": res.emotion_scores,
        "emotion_value": {
            "value_0_100": res.value_0_100,
            "valence_minus1_1": res.valence_minus1_1,
            "arousal_0_1": res.arousal_0_1,
            "explanation_zh": res.explanation_zh,
        },
    }
    if args.include_raw:
        out["raw"] = raw

    if args.pretty:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print(json.dumps(out, ensure_ascii=False))
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="face_emotion",
        description="人脸表情识别 → 情绪价值(0-100) 量化输出",
    )
    sub = p.add_subparsers(dest="cmd", required=True)

    img = sub.add_parser("image", help="从单张图片识别表情并量化情绪价值")
    img.add_argument("--image", required=True, help="图片路径（jpg/png/webp 等）")
    img.add_argument(
        "--detector-backend",
        default="opencv",
        help="人脸检测后端（deepface 参数），默认 opencv",
    )
    img.add_argument(
        "--no-enforce-detection",
        action="store_true",
        help="未检测到人脸时也尝试输出（可能不可靠）",
    )
    img.add_argument("--pretty", action="store_true", help="格式化 JSON 输出")
    img.add_argument("--include-raw", action="store_true", help="输出 DeepFace 原始结果")
    img.set_defaults(_runner=run_image)

    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args._runner(args))


if __name__ == "__main__":
    raise SystemExit(main())

