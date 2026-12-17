import os

from huggingface_hub import snapshot_download


MODEL_ID = os.getenv("EMOTION_MODEL_ID", "tabularisai/multilingual-emotion-classification")
TARGET_DIR = os.getenv("EMOTION_MODEL_PATH", "multilingual-emotion-classification")


if __name__ == "__main__":
    path = snapshot_download(
        repo_id=MODEL_ID,
        local_dir=TARGET_DIR,
        local_dir_use_symlinks=False,
    )
    print(f"Downloaded {MODEL_ID} to {path}")
