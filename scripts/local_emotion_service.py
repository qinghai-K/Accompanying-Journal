import os
from typing import List

from fastapi import FastAPI
from pydantic import BaseModel
from transformers import pipeline
import uvicorn


MODEL_PATH = os.getenv("EMOTION_MODEL_PATH", "multilingual-emotion-classification")
PORT = int(os.getenv("EMOTION_SERVICE_PORT", "5055"))


class AnalyzeRequest(BaseModel):
    text: str


class EmotionScore(BaseModel):
    label: str
    score: float


app = FastAPI(title="Local Emotion Classification Service")
classifier = None


def get_classifier():
    global classifier
    if classifier is None:
        classifier = pipeline(
            "text-classification",
            model=MODEL_PATH,
            tokenizer=MODEL_PATH,
            top_k=None,
            device=-1,
        )
    return classifier


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_PATH}


@app.post("/analyze", response_model=List[EmotionScore])
def analyze(req: AnalyzeRequest):
    text = req.text.strip()
    if not text:
      return []

    result = get_classifier()(text)
    rows = result[0] if result and isinstance(result[0], list) else result
    return [
        {"label": str(item.get("label", "")).lower(), "score": float(item.get("score", 0))}
        for item in rows
    ]


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=PORT)
