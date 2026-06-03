# AI Figure Quick Reference

[中文](QUICKREF.md)

## Common Commands

### Start
```bash
# Windows
start.bat

# Linux/Mac
./start.sh

# Docker
docker-compose up -d
```

### Testing
```bash
# Run all tests
python test_all.py

# Module-specific tests
python test_all.py --tts
python test_all.py --asr
python test_all.py --emotion
python test_all.py --llm
python test_all.py --mqtt

# Device simulator (interactive MQTT debugging)
python scripts/device_simulator.py
```

## MQTT Topics

| Function | Topic |
|----------|-------|
| Send message | `figure/figure01/input/text` |
| Receive reply | `figure/figure01/dialog/final` |
| Streaming reply | `figure/figure01/dialog/stream` |
| User emotion | `figure/figure01/emotion/user` |
| Expression state | `figure/figure01/expression/state` |
| Speaking state | `figure/figure01/speaking/state` |

## Emotion Types

`happy` | `sad` | `angry` | `surprised` | `shy` | `anxious` | `neutral`

## Expression Types

`neutral` | `happy` | `sad` | `angry` | `surprised` | `smug` | `blushing` | `thinking`

## Speaking States

`idle` | `listening` | `thinking` | `speaking` | `sleeping`

## Configuration Checklist

- [ ] QWEN_API_KEY
- [ ] DOUBAO_API_KEY
- [ ] DOUBAO_MODEL (ep-xxxxxxxx)
- [ ] Mosquitto running
- [ ] .env file created

## Troubleshooting

| Problem | Solution |
|---------|----------|
| MQTT connection failed | Check if mosquitto is running |
| API authentication failed | Check if API Key is correct |
| No audio output | Check PyAudio and system volume |
| Frontend cannot connect | Check WebSocket port 9001 |
