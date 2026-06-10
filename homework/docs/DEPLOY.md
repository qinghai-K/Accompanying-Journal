# AI Figure 部署指南

## 目录

- [快速部署](#快速部署)
- [Windows 部署](#windows-部署)
- [Linux 部署](#linux-部署)
- [Docker 部署](#docker-部署)
- [树莓派部署](#树莓派部署)
- [配置说明](#配置说明)
- [故障排除](#故障排除)

---

## 快速部署

### 前置要求

- Python 3.11+
- MQTT Broker (Mosquitto)
- 网络连接 (用于调用云端 API)

### 步骤

```bash
# 1. 克隆项目
git clone <repository-url>
cd my_ai_project

# 2. 创建虚拟环境
python -m venv venv
source venv/bin/activate  # Linux/Mac
# 或 venv\Scripts\activate  # Windows

# 3. 安装依赖
pip install -r requirements.txt

# 4. 配置环境变量
cp .env.example .env
# 编辑 .env 填入 API Key

# 5. 启动
python -m app.main
```

---

## Windows 部署

### 方法一：使用启动脚本

```bash
# 双击运行 start.bat
start.bat
```

### 方法二：手动启动

```powershell
# 1. 启动 Mosquitto (需要先安装)
mosquitto

# 2. 在新窗口启动后端
python -m app.main
```

### 安装 Mosquitto

1. 下载 [Mosquitto](https://mosquitto.org/download/)
2. 安装到默认目录
3. 启动服务：

```powershell
net start mosquitto
```

或手动运行：

```powershell
mosquitto.exe -v
```

---

## Linux 部署

### Ubuntu / Debian

```bash
# 1. 安装 Mosquitto
sudo apt update
sudo apt install mosquitto mosquitto-clients

# 2. 启动 Mosquitto 服务
sudo systemctl start mosquitto
sudo systemctl enable mosquitto

# 3. 配置权限
sudo chmod -R 755 data/

# 4. 启动应用
./start.sh
```

### CentOS / RHEL

```bash
# 1. 安装 Mosquitto
sudo yum install epel-release
sudo yum install mosquitto

# 2. 启动服务
sudo systemctl start mosquitto
sudo systemctl enable mosquitto
```

### macOS

```bash
# 1. 安装 Mosquitto (使用 Homebrew)
brew install mosquitto

# 2. 启动服务
brew services start mosquitto

# 3. 启动应用
./start.sh
```

---

## Docker 部署

### 使用 Docker Compose (推荐)

```yaml
# docker-compose.yml
version: '3.8'

services:
  mosquitto:
    image: eclipse-mosquitto:2
    ports:
      - "1883:1883"
      - "9001:9001"
    volumes:
      - ./Mosquitto/config:/mosquitto/config
      - ./Mosquitto/data:/mosquitto/data
      - ./Mosquitto/log:/mosquitto/log
    restart: unless-stopped

  ai-figure:
    build: .
    ports:
      - "8000:8000"
    environment:
      - MQTT_HOST=mosquitto
      - MQTT_PORT=1883
      - QWEN_API_KEY=${QWEN_API_KEY}
      - DOUBAO_API_KEY=${DOUBAO_API_KEY}
      - DOUBAO_MODEL=${DOUBAO_MODEL}
    volumes:
      - ./data:/app/data
      - ./.env:/app/.env
    depends_on:
      - mosquitto
    restart: unless-stopped
```

启动：

```bash
# 创建 .env 文件
cp .env.example .env
# 编辑 .env 填入 API Key

# 启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f ai-figure
```

### 使用预构建镜像

```bash
# 拉取镜像
docker pull your-registry/ai-figure:latest

# 运行
docker run -d \
  --name ai-figure \
  -p 8000:8000 \
  -e MQTT_HOST=localhost \
  -e MQTT_PORT=1883 \
  -e QWEN_API_KEY=your_key \
  -e DOUBAO_API_KEY=your_key \
  -e DOUBAO_MODEL=ep-xxx \
  -v ./data:/app/data \
  your-registry/ai-figure:latest
```

---

## 树莓派部署

### 硬件要求

- 树莓派 4B (推荐) 或 3B+
- 4GB+ RAM
- 16GB+ microSD 卡

### 步骤

```bash
# 1. 更新系统
sudo apt update && sudo apt upgrade -y

# 2. 安装依赖
sudo apt install -y python3-venv libportaudio0 libportaudio2

# 3. 克隆并配置
git clone <repo-url>
cd my_ai_project
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 4. 配置 (使用低资源设置)
# 编辑 .env
QWEN_TTS_SAMPLE_RATE=16000  # 降低采样率

# 5. 运行
python -m app.main
```

### Systemd 服务 (后台运行)

```ini
# /etc/systemd/system/ai-figure.service
[Unit]
Description=AI Figure Service
After=network.target mosquitto.service

[Service]
Type=simple
User=pi
WorkingDirectory=/home/pi/my_ai_project
ExecStart=/home/pi/my_ai_project/venv/bin/python -m app.main
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
```

启用服务：

```bash
sudo cp ai-figure.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable ai-figure
sudo systemctl start ai-figure

# 查看状态
sudo systemctl status ai-figure
```

---

## 配置说明

### 必需配置

```env
# 阿里云 DashScope (情绪识别、TTS、ASR)
QWEN_API_KEY=sk-xxxxxxxxxxxxxxxx

# 火山引擎 ARK (LLM)
DOUBAO_API_KEY=xxxxxxxxxxxxxxxx
DOUBAO_MODEL=ep-xxxxxxxxxxxxxxxx
```

### 可选配置

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| `MQTT_HOST` | localhost | MQTT 服务器地址 |
| `MQTT_PORT` | 1883 | MQTT 端口 |
| `LOG_LEVEL` | INFO | 日志级别 |
| `MIC_ENABLED` | false | 是否启用麦克风 |
| `TTS_PLAY_AUDIO` | false | 是否本地播放音频 |

### 性能优化

```env
# 生产环境建议
LOG_LEVEL=WARNING
TTS_SAVE_AUDIO=false
TTS_PLAY_AUDIO=false
```

---

## 故障排除

### MQTT 连接失败

```
[错误] 连接 MQTT 失败: Connection refused
```

**解决方案**:
1. 检查 Mosquitto 是否运行: `ps aux | grep mosquitto`
2. 检查端口是否占用: `netstat -an | grep 1883`
3. 检查防火墙: `sudo ufw allow 1883`

### API 认证失败

```
[错误] API 请求失败: 401 Unauthorized
```

**解决方案**:
1. 检查 API Key 是否正确
2. 检查 API Key 是否有效 (未过期/未撤销)
3. 检查 API 调用额度

### 音频播放无声

**检查项**:
1. 系统音量是否开启
2. PyAudio 是否正确安装
3. 音频设备是否可用

```python
import pyaudio
p = pyaudio.PyAudio()
for i in range(p.get_device_count()):
    print(p.get_device_info_by_index(i))
```

### 内存占用过高

**解决方案**:
1. 增加 Python GC 频率
2. 限制 TTS 缓存大小
3. 使用更小的模型

---

## 生产环境检查清单

- [ ] API Key 已配置
- [ ] MQTT Broker 已配置并运行
- [ ] 日志级别设为 WARNING
- [ ] 备份数据库文件 (data/ai_figure.db)
- [ ] 配置自动重启 (systemd/supervisor)
- [ ] 配置日志轮转
- [ ] 配置监控告警

---

## 安全建议

1. **不要提交 .env 到 Git**
   ```bash
   echo ".env" >> .gitignore
   ```

2. **使用环境变量而非配置文件**
   ```bash
   export QWEN_API_KEY=sk-xxx
   python -m app.main
   ```

3. **限制 MQTT 访问**
   - 配置用户名密码
   - 限制可订阅的 topic

4. **定期更新依赖**
   ```bash
   pip install -r requirements.txt --upgrade
   ```
