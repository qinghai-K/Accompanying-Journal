# AI Figure API 文档

## 概述

AI Figure 通过 MQTT 协议与前端和控制设备通信。本文档详细描述了消息协议和数据格式。

## MQTT Broker 配置

- **默认地址**: `ws://localhost:9002` (WebSocket) 或 `mqtt://localhost:1883` (TCP)
- **默认客户端前缀**: `figure/`

---

## Topic 命名规范

所有 topic 采用以下格式：

```
{scope}/{id}/{action}
```

| Scope | 说明 | 示例 |
|-------|------|------|
| `figure` | 单个手办相关 | `figure/figure01/input/text` |
| `room` | 房间/群组相关 | `room/living_room/emotion/broadcast` |
| `system` | 系统控制 | `figure/figure01/system/state` |

---

## 输入消息 (前端 → 后端)

### 1. 文本输入

**Topic**: `figure/{FIGURE_ID}/input/text`

```json
{
  "figure_id": "figure01",
  "text": "用户输入的文本",
  "emotion": "NEUTRAL",
  "share_emotion": false
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `figure_id` | string | ✅ | 手办 ID |
| `text` | string | ✅ | 用户输入的文字 |
| `emotion` | string | ❌ | 用户当前情绪 (默认 NEUTRAL) |
| `share_emotion` | boolean | ❌ | 是否广播情绪到房间 |

### 1b. 用户私聊文字（前端 ↔ 前端，经 MQTT，不经后端 LLM）

**Topic（发布到对方的收件箱）**: `figure/{FIGURE_ID}/dm/direct/{recipient_user_id}`

- `recipient_user_id`：与登录页 **User ID** 同一套 slug（小写、字母数字与 `_` `-`，最长 48）。
- 订阅：控制台已订阅 `figure/{FIGURE_ID}/#`，因此可收到发往本机 `user_id` 的消息。

**Payload（JSON）**:

```json
{
  "figure_id": "figure01",
  "from_user_id": "alice",
  "from_display_name": "Alice",
  "to_user_id": "bob",
  "text": "Hi Bob",
  "ts": 1710000000.5
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `figure_id` | string | ✅ | 与路径一致 |
| `from_user_id` | string | ✅ | 发送方 User ID |
| `from_display_name` | string | ❌ | 展示用 |
| `to_user_id` | string | ✅ | 应与 topic 中 recipient 一致 |
| `text` | string | ✅ | 私聊正文 |
| `ts` | number | ❌ | Unix 秒（可选） |

**说明**：当前为课程/原型级能力，**不验证身份**；后续由登录模块绑定真实用户后可在此 topic 上增加 ACL 或服务端中继。

### 2. 打断指令

**Topic**: `figure/{FIGURE_ID}/control`

```json
{
  "figure_id": "figure01",
  "action": "interrupt"
}
```

### 2b. 摄像头表情识别（前端控制）

**Topic（前端 → 后端）**: `figure/{FIGURE_ID}/camera/control`

```json
{ "figure_id": "figure01", "action": "start" }
```

`action`: `start` | `stop` — 启停 `CameraEmotionService`（本机摄像头 + FER+ ONNX）。

**Topic（后端 → 前端）**: `figure/{FIGURE_ID}/camera/state`

```json
{ "figure_id": "figure01", "running": true, "detail": "camera emotion service started" }
```

识别结果发布在 `figure/{FIGURE_ID}/emotion/face` 与 `figure/{FIGURE_ID}/emotion/value/face`（控制台 **Face recognition** 面板订阅）。

### 3. 唤醒指令

**Topic**: `figure/{FIGURE_ID}/wake`

```json
{
  "figure_id": "figure01"
}
```

---

## 输出消息 (后端 → 前端)

### 1. 系统状态

**Topic**: `figure/{FIGURE_ID}/system/state`

```json
{
  "figure_id": "figure01",
  "state": "online",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

| state 值 | 说明 |
|----------|------|
| `online` | 手办已上线 |
| `offline` | 手办已离线 |
| `sleeping` | 进入休眠 |
| `error` | 发生错误 |

### 2. 说话状态

**Topic**: `figure/{FIGURE_ID}/speaking/state`

```json
{
  "figure_id": "figure01",
  "state": "speaking"
}
```

| state 值 | 说明 |
|----------|------|
| `idle` | 待机 |
| `listening` | 聆听中 |
| `thinking` | 思考中 |
| `speaking` | 说话中 |
| `sleeping` | 休眠 |

### 3. 情绪识别

**Topic**: `figure/{FIGURE_ID}/emotion/user`

```json
{
  "figure_id": "figure01",
  "emotion": "happy",
  "confidence": 0.92,
  "role_style": "得意、带一点傲娇，嘴上不承认但心情很好",
  "source_text": "今天好开心！"
}
```

### 4. 用户情绪

**Topic**: `figure/{FIGURE_ID}/emotion/user`

```json
{
  "figure_id": "figure01",
  "user_id": "alice",
  "session_id": "figure01:alice",
  "emotion": "neutral",
  "confidence": 0.85,
  "role_style": "傲娇基调，平静但带一丝高冷",
  "source_text": "用户说的话"
}
```

**情绪类型值**:

| 值 | 说明 |
|----|------|
| `happy` | 开心 |
| `sad` | 难过 |
| `angry` | 生气 |
| `surprised` | 惊讶 |
| `shy` | 害羞/傲娇 |
| `anxious` | 焦虑/担忧 |
| `neutral` | 中性 |

### 5. 表情状态

**Topic**: `figure/{FIGURE_ID}/expression/state`

```json
{
  "figure_id": "figure01",
  "expression": "happy",
  "emotion": "HAPPY"
}
```

**表情类型值**:

| 值 | 说明 |
|----|------|
| `neutral` | 自然 |
| `happy` | 开心 |
| `sad` | 难过 |
| `angry` | 生气 |
| `surprised` | 惊讶 |
| `smug` | 得意 |
| `blushing` | 脸红 |
| `thinking` | 思考 |

### 6. 流式对话片段

**Topic**: `figure/{FIGURE_ID}/dialog/stream`

```json
{
  "figure_id": "figure01",
  "segment_index": 0,
  "text": "你好！",
  "is_final": false
}
```

### 7. 对话最终回复

**Topic**: `figure/{FIGURE_ID}/dialog/final`

```json
{
  "figure_id": "figure01",
  "reply": "很高兴见到你！",
  "emotion": "HAPPY",
  "role_emotion": "EXCITED"
}
```

### 8. TTS 音频片段

**Topic**: `figure/{FIGURE_ID}/tts/segment`

```json
{
  "figure_id": "figure01",
  "segment_index": 0,
  "text": "你好！",
  "audio_url": "file:///data/audio/segment_001.mp3",
  "duration_ms": 1500,
  "mouth_open_level": 0.6
}
```

---

## 房间广播 (情绪共享)

当用户开启情绪分享 (`share_emotion: true`) 时，后端会向房间广播脱敏情绪：

**Topic**: `room/{ROOM_ID}/emotion/broadcast`

```json
{
  "figure_id": "figure01",
  "emotion": "HAPPY",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

---

## 角色数据管理

### 1. 读取角色数据

**Request Topic**: `figure/{FIGURE_ID}/role/data/get`

```json
{
  "request_id": "uuid-xxx",
  "figure_id": "figure01",
  "include_history": true
}
```

**Response Topic**: `figure/{FIGURE_ID}/role/data/response`

```json
{
  "request_id": "uuid-xxx",
  "ok": true,
  "data": {
    "name": "明日香",
    "persona": "傲娇、强势...",
    "voice_settings": {...}
  }
}
```

### 2. 写入角色数据

**Topic**: `figure/{FIGURE_ID}/role/data/set`

```json
{
  "request_id": "uuid-xxx",
  "figure_id": "figure01",
  "data": {
    "name": "明日香",
    "persona": "新的性格设定..."
  }
}
```

### 3. 打包导出

**Topic**: `figure/{FIGURE_ID}/role/data/pack`

```json
{
  "request_id": "uuid-xxx",
  "figure_id": "figure01",
  "include_history": true,
  "include_voice_profile": true
}
```

### 4. 清空数据

**Topic**: `figure/{FIGURE_ID}/role/data/clear`

```json
{
  "request_id": "uuid-xxx",
  "figure_id": "figure01",
  "mode": "soft"
}
```

| mode | 说明 |
|------|------|
| `soft` | 软删除，可恢复 |
| `hard` | 硬删除，不可恢复 |

---

## WebSocket 连接

除了标准 MQTT，也可以通过 WebSocket 连接：

```javascript
// 连接地址
const wsUrl = 'ws://localhost:9002'

// MQTT.js WebSocket 连接示例
const client = mqtt.connect(wsUrl, {
  clientId: 'web_console',
  keepalive: 60,
  reconnectPeriod: 1000
})

// 订阅所有消息
client.subscribe('figure/#')

// 处理消息
client.on('message', (topic, payload) => {
  const data = JSON.parse(payload.toString())
  console.log(topic, data)
})
```

---

## 错误码

| 错误码 | 说明 |
|--------|------|
| `ERR_MQTT_CONNECT` | MQTT 连接失败 |
| `ERR_MQTT_PUBLISH` | 消息发布失败 |
| `ERR_API_TIMEOUT` | API 请求超时 |
| `ERR_API_AUTH` | API 认证失败 |
| `ERR_AUDIO_PLAY` | 音频播放失败 |
| `ERR_EMOTION_DETECT` | 情绪识别失败 |
| `ERR_LLM_STREAM` | LLM 流式响应错误 |

---

## 示例代码

### Python (gmqtt)

```python
import asyncio
import gmqtt

async def on_message(client, topic, payload, qos, properties):
    print(f"{topic}: {payload}")

client = gmqtt.Client(client_id="test_client")
client.on_message = on_message
await client.connect("localhost", 1883)
client.subscribe("figure/#")

# 发布消息
import json
client.publish(
    "figure/figure01/input/text",
    json.dumps({"figure_id": "figure01", "text": "你好"})
)

await asyncio.sleep(60)
await client.disconnect()
```

### JavaScript (mqtt.js)

```javascript
import mqtt from 'mqtt'

const client = mqtt.connect('ws://localhost:9002')

client.on('connect', () => {
  console.log('Connected')
  client.subscribe('figure/#')
})

client.on('message', (topic, message) => {
  const data = JSON.parse(message.toString())
  console.log(topic, data)
})

// 发送消息
client.publish('figure/figure01/input/text', JSON.stringify({
  figure_id: 'figure01',
  text: '你好',
  emotion: 'NEUTRAL',
  share_emotion: false
}))
```
