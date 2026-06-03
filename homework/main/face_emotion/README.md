# 人脸表情识别 → 情绪价值（0-100）

本模块用于从**人物面部表情**推断情绪（angry/happy/sad/...），并进一步量化为一个可用于交互策略的 **“情绪价值”**：

- `value_0_100`: 0-100，越高越偏积极
- `valence_minus1_1`: -1 到 1（愉悦度）
- `arousal_0_1`: 0 到 1（唤醒度）

> 说明：这里的量化是工程侧可用的启发式映射，建议后续结合你项目已有的语音/文本情绪链路做融合。

## 安装依赖（可选）

当前项目 `requirements.txt` 里没有包含视觉依赖，本模块采用可选安装方式：

```bash
pip install deepface opencv-python
```

如果你希望把它固定进项目依赖，也可以把上面两行加入根目录 `requirements.txt`。

## 快速使用（单张图片）

在仓库根目录运行：

```bash
python -m main.face_emotion.cli image --image "path/to/face.jpg" --pretty
```

输出示例（字段会更全）：

```json
{
  "dominant_emotion": "happy",
  "confidence": 0.93,
  "emotion_scores": { "...": 0.01 },
  "emotion_value": {
    "value_0_100": 92,
    "valence_minus1_1": 0.84,
    "arousal_0_1": 0.66,
    "explanation_zh": "面部表情更偏积极/愉悦，情绪价值较高。"
  }
}
```

