# 🎀 AI Figure - Smart Figure Console

> Desktop AI Figure Python Backend + Web Console

[![Python Version](https://img.shields.io/badge/python-3.11+-blue.svg)](https://www.python.org/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

[中文文档](README.md)

**Character Style**: Asuka (Tsundere, assertive, competitive — cold on the surface but caring underneath)

---

## ✨ Features

- 🎙️ **Voice Conversation** - Real-time mic ASR + TTS synthesis
- 🧠 **Emotion Recognition** - Smart user emotion detection with dynamic AI behavior adjustment
- 💬 **Streaming Chat** - LLM streaming responses with real-time output
- 😄 **Expression Control** - Emotion-to-expression mapping with multiple facial states
- 🔊 **Audio Playback** - Local audio playback with barge-in support
- 🏠 **Memory System** - Short-term conversation memory + long-term user profile
- 📡 **MQTT Communication** - Real-time bidirectional messaging with WebSocket support
- 🎨 **Web Console** - Modern control interface with real-time monitoring

---

## 🚀 Quick Start

### 1. Install Dependencies

```bash
# Clone the project
git clone <repository-url>
cd my_ai_project

# Create virtual environment (recommended)
python -m venv venv
source venv/bin/activate  # Linux/Mac
# venv\Scripts\activate   # Windows

# Install dependencies
pip install -r requirements.txt
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
# Edit .env and fill in the required settings below:
```

**Required Configuration**:

| Setting | Description | Get It |
|---------|-------------|--------|
| `QWEN_API_KEY` | Alibaba Cloud DashScope API Key | [Get Key](https://dashscope.console.aliyun.com/apiKey) |
| `DOUBAO_API_KEY` | Volcengine ARK API Key | [Get Key](https://console.volcengine.com/ark) |
| `DOUBAO_MODEL` | Doubao endpoint ID (`ep-xxxxxxxx`) | ARK Console → Inference Endpoints |

### 3. Start Services

**Option A: Use Startup Script (Windows)**

```bash
start.bat
```

**Option B: Manual Start**

```bash
# Terminal 1: Start Mosquitto broker
mosquitto

# Terminal 2: Start backend
python -m app.main
```

**Option C: Docker Deployment**

```bash
docker-compose up -d
```

### 4. Open Console

Open `frontend/index.html` in your browser.

Or use the startup script and select "Open Frontend Preview".

---

## 📁 Project Structure

```
my_ai_project/
├── app/                    # Python backend
│   ├── main.py            # Entry point
│   ├── config.py          # Configuration management
│   ├── logger.py          # Logging configuration
│   ├── models/            # Data models
│   ├── mqtt/             # MQTT client
│   ├── integrations/     # Third-party API integrations
│   ├── services/         # Business logic
│   └── db/               # Database layer
├── main/                  # Standalone executable modules
│   ├── face_emotion/     # FER+ facial emotion recognition (ONNX)
│   └── services/         # Camera emotion service
├── frontend/              # Web console
│   └── index.html        # Main page
├── docs/                  # Documentation
│   ├── API.md            # API protocol documentation
│   ├── API_EN.md         # API protocol documentation (English)
│   ├── DEPLOY.md         # Deployment guide
│   ├── DEPLOY_EN.md      # Deployment guide (English)
│   └── EMOTION_BROADCAST.md  # Emotion broadcast mechanism
├── scripts/               # Utility scripts
├── data/                  # Data directory
│   ├── audio/            # TTS audio files
│   └── voices/           # Voice configurations
├── .env.example          # Environment variable example
├── requirements.txt       # Python dependencies
├── Dockerfile             # Docker image
├── docker-compose.yml     # Docker Compose
├── start.bat             # Windows startup script
└── test_all.py           # Unified test script
```

---

## 🎯 Conversation Flow

```
User speaks
  → MicASR (WebSocket streaming recognition)
  → Orchestrator receives final text
  → EmotionService (emotion recognition + Asuka style mapping)
  → StreamPipeline:
      ├── DoubaoLLM streaming generation
      ├── Sentence segmentation
      ├── QwenTTS audio synthesis
      └── PyAudio local playback
  → MQTT publishes status updates
```

---

## 📡 MQTT Message Protocol

All topics use the prefix: `figure/{FIGURE_ID}/` (default: `figure/figure01/`)

| Topic | Direction | Description |
|-------|-----------|-------------|
| `input/text` | → Backend | User text input |
| `input/audio` | → Backend | Audio file path input |
| `emotion/user` | Backend → | User emotion recognition result |
| `emotion/face` | Backend → | Camera facial emotion result |
| `dialog/stream` | Backend → | Streaming dialog segments |
| `dialog/final` | Backend → | Final dialog reply |
| `tts/segment` | Backend → | TTS audio segment |
| `speaking/state` | Backend → | Speaking state |
| `expression/state` | Backend → | Expression state |
| `speaker/identified` | Backend → | Speaker identification result |

For detailed protocol, see [API Documentation](docs/API_EN.md).

---

## 🔧 Configuration Options

### Main Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `MQTT_HOST` | localhost | MQTT server address |
| `MQTT_PORT` | 1883 | MQTT port |
| `FIGURE_ID` | figure01 | Figure ID |
| `LOG_LEVEL` | INFO | Log level |
| `MIC_ENABLED` | false | Enable microphone |
| `WAKE_WORD_ENABLED` | true | Enable wake word |

### TTS Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `TTS_PROVIDER` | qwen_tts | TTS provider |
| `QWEN_TTS_MODEL` | qwen3-tts-flash | TTS model |
| `QWEN_TTS_VOICE` | Maia | Voice type |

For full configuration, see [.env.example](.env.example).

---

## 🧪 Testing

### Using the Unified Test Script

```bash
# Run all tests
python test_all.py

# Run specific module tests
python test_all.py --tts       # TTS synthesis
python test_all.py --asr       # ASR recognition
python test_all.py --emotion   # Emotion recognition
python test_all.py --llm       # LLM dialog
python test_all.py --mqtt      # MQTT connection

# Interactive test
python test_all.py --interactive
```

### Individual Test Scripts

```bash
# Test the streaming dialog pipeline directly
python test_all.py --pipeline

# Utility scripts in scripts/ directory
python scripts/device_simulator.py  # MQTT device simulator (interactive)
python scripts/enroll_voice.py      # Voice print enrollment
```

---

## 🐳 Docker Deployment

### Using Docker Compose (Recommended)

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Build Image

```bash
docker build -t ai-figure:latest .
docker run -d -p 1883:1883 -p 9001:9001 \
  -e QWEN_API_KEY=your_key \
  -e DOUBAO_API_KEY=your_key \
  ai-figure:latest
```

For detailed deployment instructions, see [Deployment Guide](docs/DEPLOY_EN.md).

---

## 📊 Feature Status

| Feature | Status | Notes |
|---------|--------|-------|
| MQTT Communication | ✅ | WebSocket/TCP |
| Wake Word Detection | ⚠️ | Mock implementation |
| Mic ASR | ✅ | DashScope WebSocket |
| Emotion Recognition | ✅ | qwen3.5-flash |
| LLM Streaming Dialog | ✅ | Doubao ARK |
| Streaming Pipeline | ✅ | token→TTS→playback |
| TTS Synthesis | ✅ | qwen3-tts-flash |
| Audio Playback | ✅ | PyAudio + barge-in |
| Barge-in Mechanism | ✅ | Barge-in |
| Memory System | ✅ | Short-term + long-term |
| Expression Control | ✅ | Emotion→expression mapping |
| Voice Print Enrollment | ⚠️ | Reserved interface |
| Viseme Lip Sync | ⚠️ | Fixed values |

---

## 🔮 Planned Features

- [ ] Real offline wake engine (pvporcupine / openwakeword)
- [ ] Real Viseme phoneme-driven lip sync
- [ ] Real-time streaming TTS
- [ ] Voice print recognition integration
- [ ] Multi-figure support

---

## 📚 Documentation

- [API Protocol Documentation](docs/API_EN.md) - MQTT message format details
- [Deployment Guide](docs/DEPLOY_EN.md) - Deployment instructions for various environments
- [Emotion Broadcast Documentation](docs/EMOTION_BROADCAST.md) - Emotion sharing mechanism

---

## 🛠️ Tech Stack

- **Python**: 3.11+ / asyncio
- **MQTT**: gmqtt + Mosquitto
- **LLM**: Doubao (Volcengine ARK)
- **AI Services**: Alibaba Cloud DashScope
  - Emotion Recognition: qwen3.5-flash (`QWEN_EMOTION_MODEL`)
  - TTS: qwen3-tts-flash (`QWEN_TTS_MODEL`)
  - ASR: qwen3-asr-flash-realtime (`QWEN_ASR_MODEL`)
- **Database**: SQLite + SQLAlchemy
- **Configuration**: pydantic-settings
- **Logging**: loguru
- **Frontend**: HTML/CSS/JavaScript + MQTT.js

---

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

---

## 🤝 Contributing

Issues and Pull Requests are welcome!

---

<p align="center">
  Made with ❤️ for AI Figure Project
</p>
