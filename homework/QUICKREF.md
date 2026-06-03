# AI Figure 快速参考

[English](QUICKREF_EN.md)

## 常用命令

### 启动
```bash
# Windows
start.bat

# Linux/Mac
./start.sh

# Docker
docker-compose up -d
```

### 测试
```bash
# 统一测试
python test_all.py

# 分模块测试
python test_all.py --tts
python test_all.py --asr
python test_all.py --emotion
python test_all.py --llm
python test_all.py --mqtt

# 设备模拟器（MQTT 交互式调试）
python scripts/device_simulator.py
```

## MQTT Topics

| 功能 | Topic |
|------|-------|
| 发送消息 | `figure/figure01/input/text` |
| 接收回复 | `figure/figure01/dialog/final` |
| 流式回复 | `figure/figure01/dialog/stream` |
| 用户情绪 | `figure/figure01/emotion/user` |
| 表情状态 | `figure/figure01/expression/state` |
| 说话状态 | `figure/figure01/speaking/state` |

## 情绪类型

`happy` | `sad` | `angry` | `surprised` | `shy` | `anxious` | `neutral`

## 表情类型

`neutral` | `happy` | `sad` | `angry` | `surprised` | `smug` | `blushing` | `thinking`

## 说话状态

`idle` | `listening` | `thinking` | `speaking` | `sleeping`

## 配置检查清单

- [ ] QWEN_API_KEY
- [ ] DOUBAO_API_KEY
- [ ] DOUBAO_MODEL (ep-xxxxxxxx)
- [ ] Mosquitto 运行中
- [ ] .env 文件已创建

## 故障排除

| 问题 | 解决 |
|------|------|
| MQTT 连接失败 | 检查 mosquitto 是否运行 |
| API 认证失败 | 检查 API Key 是否正确 |
| 无声音 | 检查 PyAudio 和系统音量 |
| 前端无法连接 | 检查 WebSocket 端口 9001 |
