# 🎀 AI Figure - 智能手办控制台

> 桌面 AI 手办 Python 后端 + Web 控制台

[![Python Version](https://img.shields.io/badge/python-3.11+-blue.svg)](https://www.python.org/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**角色风格**：明日香（傲娇、强势、好胜心强，表面冷漠实则在意）

[English](README_EN.md)

---

## ✨ 功能特性

- 🎙️ **语音对话** - 麦克风实时 ASR + TTS 语音合成
- 🧠 **情绪识别** - 智能识别用户情绪，动态调整 AI 表现
- 💬 **流式对话** - LLM 流式响应，实时输出
- 😄 **表情控制** - 情绪→表情映射，多种面部状态
- 🔊 **语音播放** - 本机音频播放，支持打断 (barge-in)
- 🏠 **记忆系统** - 短期对话记忆 + 长期用户画像
- 📡 **MQTT 通信** - 实时双向通信，支持 WebSocket
- 🎨 **Web 控制台** - 现代化控制界面，实时监控

---

## 🚀 快速开始

### 1. 安装依赖

```bash
# 克隆项目
git clone <repository-url>
cd my_ai_project

# 创建虚拟环境 (推荐)
python -m venv venv
source venv/bin/activate  # Linux/Mac
# venv\Scripts\activate   # Windows

# 安装依赖
pip install -r requirements.txt
```

### 2. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env，填入以下必需配置：
```

**必需配置**：

| 配置项 | 说明 | 获取地址 |
|--------|------|----------|
| `QWEN_API_KEY` | 阿里云 DashScope API Key | [获取地址](https://dashscope.console.aliyun.com/apiKey) |
| `DOUBAO_API_KEY` | 火山引擎 ARK API Key | [获取地址](https://console.volcengine.com/ark) |
| `DOUBAO_MODEL` | 豆包 endpoint id (`ep-xxxxxxxx`) | ARK 控制台 → 推理接入点 |

### 3. 启动服务

**方式一：使用启动脚本 (Windows)**

```bash
start.bat
```

**方式二：手动启动**

```bash
# 终端 1: 启动 Mosquitto broker
mosquitto

# 终端 2: 启动后端
python -m app.main
```

**方式三：Docker 部署**

```bash
docker-compose up -d
```

### 4. 打开控制台

在浏览器中打开 `frontend/index.html`

或使用启动脚本选择 "打开前端预览"。

---

## 📁 项目结构

```
my_ai_project/
├── app/                    # Python 后端
│   ├── main.py            # 启动入口
│   ├── config.py          # 配置管理
│   ├── logger.py          # 日志配置
│   ├── models/            # 数据模型
│   ├── mqtt/             # MQTT 客户端
│   ├── integrations/     # 第三方 API
│   ├── services/         # 业务逻辑
│   └── db/               # 数据库
├── main/                  # 独立可执行模块
│   ├── face_emotion/     # FER+ 面部情绪识别（ONNX）
│   └── services/         # 摄像头情绪服务
├── frontend/              # Web 控制台
│   └── index.html        # 主页面
├── docs/                  # 文档
│   ├── API.md            # API 协议文档
│   ├── API_EN.md         # API 协议文档（英文）
│   ├── DEPLOY.md         # 部署指南
│   ├── DEPLOY_EN.md      # 部署指南（英文）
│   └── EMOTION_BROADCAST.md  # 情绪广播机制
├── scripts/               # 辅助脚本
├── data/                  # 数据目录
│   ├── audio/            # TTS 音频文件
│   └── voices/           # 声音配置
├── .env.example          # 环境变量示例
├── requirements.txt       # Python 依赖
├── Dockerfile             # Docker 镜像
├── docker-compose.yml     # Docker Compose
├── start.bat             # Windows 启动脚本
└── test_all.py           # 统一测试脚本
```

---

## 🎯 对话流程

```
用户说话
  → MicASR (WebSocket 流式识别)
  → Orchestrator 收到 final text
  → EmotionService (情绪识别 + Asuka 风格映射)
  → StreamPipeline:
      ├── DoubaoLLM 流式生成
      ├── 句子切分
      ├── QwenTTS 合成音频
      └── PyAudio 本机播放
  → MQTT 发布状态更新
```

---

## 📡 MQTT 消息协议

所有 topic 前缀：`figure/{FIGURE_ID}/` (默认 `figure/figure01/`)

| Topic | 方向 | 说明 |
|-------|------|------|
| `input/text` | → 后端 | 用户输入文本 |
| `input/audio` | → 后端 | 音频文件路径输入 |
| `emotion/user` | 后端 → | 用户情绪识别结果 |
| `emotion/face` | 后端 → | 摄像头面部情绪结果 |
| `dialog/stream` | 后端 → | 流式对话片段 |
| `dialog/final` | 后端 → | 对话最终回复 |
| `tts/segment` | 后端 → | TTS 音频片段 |
| `speaking/state` | 后端 → | 说话状态 |
| `expression/state` | 后端 → | 表情状态 |
| `speaker/identified` | 后端 → | 说话人识别结果 |

详细协议见 [API 文档](docs/API.md)。

---

## 🔧 配置选项

### 主要配置

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| `MQTT_HOST` | localhost | MQTT 服务器 |
| `MQTT_PORT` | 1883 | MQTT 端口 |
| `FIGURE_ID` | figure01 | 手办 ID |
| `LOG_LEVEL` | INFO | 日志级别 |
| `MIC_ENABLED` | false | 启用麦克风 |
| `WAKE_WORD_ENABLED` | true | 启用唤醒词 |

### TTS 配置

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| `TTS_PROVIDER` | qwen_tts | TTS 提供商 |
| `QWEN_TTS_MODEL` | qwen3-tts-flash | TTS 模型 |
| `QWEN_TTS_VOICE` | Maia | 语音类型 |

完整配置见 [.env.example](.env.example)。

---

## 🧪 测试

### 使用统一测试脚本

```bash
# 运行所有测试
python test_all.py

# 分模块测试
python test_all.py --tts       # TTS 合成
python test_all.py --asr       # ASR 识别
python test_all.py --emotion   # 情绪识别
python test_all.py --llm       # LLM 对话
python test_all.py --mqtt      # MQTT 连接

# 交互式测试
python test_all.py --interactive
```

### 单独测试脚本

```bash
# 通过 --pipeline 参数直接测试流式对话
python test_all.py --pipeline

# 通过 scripts/ 目录下的辅助脚本
python scripts/device_simulator.py  # MQTT 设备模拟器（交互式）
python scripts/enroll_voice.py      # 声纹注册
```

---

## 🐳 Docker 部署

### 使用 Docker Compose (推荐)

```bash
# 启动所有服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

### 构建镜像

```bash
docker build -t ai-figure:latest .
docker run -d -p 1883:1883 -p 9001:9001 \
  -e QWEN_API_KEY=your_key \
  -e DOUBAO_API_KEY=your_key \
  ai-figure:latest
```

详细部署说明见 [部署指南](docs/DEPLOY.md)。

---

## 📊 功能状态

| 功能 | 状态 | 说明 |
|------|------|------|
| MQTT 通信 | ✅ | WebSocket/TCP |
| 唤醒词检测 | ⚠️ | Mock 实现 |
| 麦克风 ASR | ✅ | DashScope WebSocket |
| 情绪识别 | ✅ | qwen3.5-flash |
| LLM 流式对话 | ✅ | 豆包 ARK |
| 流式 Pipeline | ✅ | token→TTS→播放 |
| TTS 合成 | ✅ | qwen3-tts-flash |
| 音频播放 | ✅ | PyAudio + 打断 |
| 打断机制 | ✅ | Barge-in |
| 记忆系统 | ✅ | 短期+长期 |
| 表情控制 | ✅ | 情绪→表情映射 |
| 声纹注册 | ⚠️ | 预留接口 |
| Viseme 口型 | ⚠️ | 固定值 |

---

## 🔮 待实现功能

- [ ] 真实离线唤醒引擎 (pvporcupine / openwakeword)
- [ ] 真实 Viseme 音素驱动
- [ ] 实时流式 TTS
- [ ] 声纹识别接入
- [ ] 多手办支持

---

## 📚 文档

- [API 协议文档](docs/API.md) / [English](docs/API_EN.md) - MQTT 消息格式详解
- [部署指南](docs/DEPLOY.md) / [English](docs/DEPLOY_EN.md) - 各种环境部署说明
- [角色广播文档](docs/EMOTION_BROADCAST.md) - 情绪共享机制

---

## 🛠️ 技术栈

- **Python**: 3.11+ / asyncio
- **MQTT**: gmqtt + Mosquitto
- **LLM**: 豆包 (火山引擎 ARK)
- **AI 服务**: 阿里云 DashScope
  - 情绪识别: qwen3.5-flash（`QWEN_EMOTION_MODEL`）
  - TTS: qwen3-tts-flash（`QWEN_TTS_MODEL`）
  - ASR: qwen3-asr-flash-realtime（`QWEN_ASR_MODEL`）
- **数据库**: SQLite + SQLAlchemy
- **配置**: pydantic-settings
- **日志**: loguru
- **前端**: HTML/CSS/JavaScript + MQTT.js

---

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

---

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

---

<p align="center">
  Made with ❤️ for AI Figure Project
</p>
