# AI Figure Deployment Guide

## Table of Contents

- [Quick Deployment](#quick-deployment)
- [Windows Deployment](#windows-deployment)
- [Linux Deployment](#linux-deployment)
- [Docker Deployment](#docker-deployment)
- [Raspberry Pi Deployment](#raspberry-pi-deployment)
- [Configuration Reference](#configuration-reference)
- [Troubleshooting](#troubleshooting)

[中文文档](DEPLOY.md)

---

## Quick Deployment

### Prerequisites

- Python 3.11+
- MQTT Broker (Mosquitto)
- Network connection (for calling cloud APIs)

### Steps

```bash
# 1. Clone the project
git clone <repository-url>
cd my_ai_project

# 2. Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
# or venv\Scripts\activate  # Windows

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure environment variables
cp .env.example .env
# Edit .env and fill in API Keys

# 5. Start
python -m app.main
```

---

## Windows Deployment

### Method 1: Using Startup Script

```bash
# Double-click to run start.bat
start.bat
```

### Method 2: Manual Start

```powershell
# 1. Start Mosquitto (must be installed first)
mosquitto

# 2. Start backend in a new window
python -m app.main
```

### Installing Mosquitto

1. Download [Mosquitto](https://mosquitto.org/download/)
2. Install to the default directory
3. Start the service:

```powershell
net start mosquitto
```

Or run manually:

```powershell
mosquitto.exe -v
```

---

## Linux Deployment

### Ubuntu / Debian

```bash
# 1. Install Mosquitto
sudo apt update
sudo apt install mosquitto mosquitto-clients

# 2. Start Mosquitto service
sudo systemctl start mosquitto
sudo systemctl enable mosquitto

# 3. Configure permissions
sudo chmod -R 755 data/

# 4. Start the application
./start.sh
```

### CentOS / RHEL

```bash
# 1. Install Mosquitto
sudo yum install epel-release
sudo yum install mosquitto

# 2. Start the service
sudo systemctl start mosquitto
sudo systemctl enable mosquitto
```

### macOS

```bash
# 1. Install Mosquitto (via Homebrew)
brew install mosquitto

# 2. Start the service
brew services start mosquitto

# 3. Start the application
./start.sh
```

---

## Docker Deployment

### Using Docker Compose (Recommended)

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

Start:

```bash
# Create .env file
cp .env.example .env
# Edit .env and fill in API Keys

# Start services
docker-compose up -d

# View logs
docker-compose logs -f ai-figure
```

### Using Pre-built Image

```bash
# Pull image
docker pull your-registry/ai-figure:latest

# Run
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

## Raspberry Pi Deployment

### Hardware Requirements

- Raspberry Pi 4B (recommended) or 3B+
- 4GB+ RAM
- 16GB+ microSD card

### Steps

```bash
# 1. Update system
sudo apt update && sudo apt upgrade -y

# 2. Install dependencies
sudo apt install -y python3-venv libportaudio0 libportaudio2

# 3. Clone and configure
git clone <repo-url>
cd my_ai_project
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 4. Configure (use low-resource settings)
# Edit .env
QWEN_TTS_SAMPLE_RATE=16000  # Lower sample rate

# 5. Run
python -m app.main
```

### Systemd Service (Background)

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

Enable the service:

```bash
sudo cp ai-figure.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable ai-figure
sudo systemctl start ai-figure

# Check status
sudo systemctl status ai-figure
```

---

## Configuration Reference

### Required Configuration

```env
# Alibaba Cloud DashScope (emotion recognition, TTS, ASR)
QWEN_API_KEY=sk-xxxxxxxxxxxxxxxx

# Volcengine ARK (LLM)
DOUBAO_API_KEY=xxxxxxxxxxxxxxxx
DOUBAO_MODEL=ep-xxxxxxxxxxxxxxxx
```

### Optional Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `MQTT_HOST` | localhost | MQTT server address |
| `MQTT_PORT` | 1883 | MQTT port |
| `LOG_LEVEL` | INFO | Log level |
| `MIC_ENABLED` | false | Enable microphone |
| `TTS_PLAY_AUDIO` | false | Play audio locally |

### Performance Optimization

```env
# Recommended for production
LOG_LEVEL=WARNING
TTS_SAVE_AUDIO=false
TTS_PLAY_AUDIO=false
```

---

## Troubleshooting

### MQTT Connection Failed

```
[Error] MQTT connection failed: Connection refused
```

**Solutions**:
1. Check if Mosquitto is running: `ps aux | grep mosquitto`
2. Check if the port is in use: `netstat -an | grep 1883`
3. Check firewall: `sudo ufw allow 1883`

### API Authentication Failed

```
[Error] API request failed: 401 Unauthorized
```

**Solutions**:
1. Check if the API Key is correct
2. Check if the API Key is valid (not expired/revoked)
3. Check API call quota

### No Audio Output

**Checklist**:
1. Is system volume turned on?
2. Is PyAudio installed correctly?
3. Is the audio device available?

```python
import pyaudio
p = pyaudio.PyAudio()
for i in range(p.get_device_count()):
    print(p.get_device_info_by_index(i))
```

### High Memory Usage

**Solutions**:
1. Increase Python GC frequency
2. Limit TTS cache size
3. Use smaller models

---

## Production Checklist

- [ ] API Keys configured
- [ ] MQTT Broker configured and running
- [ ] Log level set to WARNING
- [ ] Database file backed up (data/ai_figure.db)
- [ ] Auto-restart configured (systemd/supervisor)
- [ ] Log rotation configured
- [ ] Monitoring and alerts configured

---

## Security Recommendations

1. **Do not commit .env to Git**
   ```bash
   echo ".env" >> .gitignore
   ```

2. **Use environment variables instead of config files**
   ```bash
   export QWEN_API_KEY=sk-xxx
   python -m app.main
   ```

3. **Restrict MQTT access**
   - Configure username and password
   - Limit subscribable topics

4. **Regularly update dependencies**
   ```bash
   pip install -r requirements.txt --upgrade
   ```
