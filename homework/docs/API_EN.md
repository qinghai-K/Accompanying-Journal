# AI Figure API Documentation

## Overview

AI Figure communicates with the frontend and control devices via the MQTT protocol. This document describes the message protocol and data formats in detail.

[中文文档](API.md)

## MQTT Broker Configuration

- **Default address**: `ws://localhost:9002` (WebSocket) or `mqtt://localhost:1883` (TCP)
- **Default client prefix**: `figure/`

---

## Topic Naming Convention

All topics follow this format:

```
{scope}/{id}/{action}
```

| Scope | Description | Example |
|-------|-------------|---------|
| `figure` | Single figure related | `figure/figure01/input/text` |
| `room` | Room/group related | `room/living_room/emotion/broadcast` |
| `system` | System control | `figure/figure01/system/state` |

---

## Input Messages (Frontend → Backend)

### 1. Text Input

**Topic**: `figure/{FIGURE_ID}/input/text`

```json
{
  "figure_id": "figure01",
  "text": "User input text",
  "emotion": "NEUTRAL",
  "share_emotion": false
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `figure_id` | string | ✅ | Figure ID |
| `text` | string | ✅ | User input text |
| `emotion` | string | ❌ | Current user emotion (default: NEUTRAL) |
| `share_emotion` | boolean | ❌ | Whether to broadcast emotion to room |

### 2. Interrupt Command

**Topic**: `figure/{FIGURE_ID}/control`

```json
{
  "figure_id": "figure01",
  "action": "interrupt"
}
```

### 3. Wake Command

**Topic**: `figure/{FIGURE_ID}/wake`

```json
{
  "figure_id": "figure01"
}
```

---

## Output Messages (Backend → Frontend)

### 1. System State

**Topic**: `figure/{FIGURE_ID}/system/state`

```json
{
  "figure_id": "figure01",
  "state": "online",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

| State Value | Description |
|-------------|-------------|
| `online` | Figure is online |
| `offline` | Figure is offline |
| `sleeping` | Entering sleep mode |
| `error` | An error occurred |

### 2. Speaking State

**Topic**: `figure/{FIGURE_ID}/speaking/state`

```json
{
  "figure_id": "figure01",
  "state": "speaking"
}
```

| State Value | Description |
|-------------|-------------|
| `idle` | Idle / standby |
| `listening` | Listening |
| `thinking` | Thinking |
| `speaking` | Speaking |
| `sleeping` | Sleeping |

### 3. Emotion Recognition

**Topic**: `figure/{FIGURE_ID}/emotion/user`

```json
{
  "figure_id": "figure01",
  "emotion": "happy",
  "confidence": 0.92,
  "role_style": "Smug, slightly tsundere — won't admit it but feeling great",
  "source_text": "I'm so happy today!"
}
```

### 4. User Emotion (with session info)

**Topic**: `figure/{FIGURE_ID}/emotion/user`

```json
{
  "figure_id": "figure01",
  "user_id": "alice",
  "session_id": "figure01:alice",
  "emotion": "neutral",
  "confidence": 0.85,
  "role_style": "Tsundere baseline, calm but slightly aloof",
  "source_text": "What the user said"
}
```

**Emotion Type Values**:

| Value | Description |
|-------|-------------|
| `happy` | Happy |
| `sad` | Sad |
| `angry` | Angry |
| `surprised` | Surprised |
| `shy` | Shy / tsundere |
| `anxious` | Anxious / worried |
| `neutral` | Neutral |

### 5. Expression State

**Topic**: `figure/{FIGURE_ID}/expression/state`

```json
{
  "figure_id": "figure01",
  "expression": "happy",
  "emotion": "HAPPY"
}
```

**Expression Type Values**:

| Value | Description |
|-------|-------------|
| `neutral` | Natural |
| `happy` | Happy |
| `sad` | Sad |
| `angry` | Angry |
| `surprised` | Surprised |
| `smug` | Smug |
| `blushing` | Blushing |
| `thinking` | Thinking |

### 6. Streaming Dialog Segment

**Topic**: `figure/{FIGURE_ID}/dialog/stream`

```json
{
  "figure_id": "figure01",
  "segment_index": 0,
  "text": "Hello!",
  "is_final": false
}
```

### 7. Final Dialog Reply

**Topic**: `figure/{FIGURE_ID}/dialog/final`

```json
{
  "figure_id": "figure01",
  "reply": "Nice to meet you!",
  "emotion": "HAPPY",
  "role_emotion": "EXCITED"
}
```

### 8. TTS Audio Segment

**Topic**: `figure/{FIGURE_ID}/tts/segment`

```json
{
  "figure_id": "figure01",
  "segment_index": 0,
  "text": "Hello!",
  "audio_url": "file:///data/audio/segment_001.mp3",
  "duration_ms": 1500,
  "mouth_open_level": 0.6
}
```

---

## Room Broadcast (Emotion Sharing)

When the user enables emotion sharing (`share_emotion: true`), the backend broadcasts sanitized emotion data to the room:

**Topic**: `room/{ROOM_ID}/emotion/broadcast`

```json
{
  "figure_id": "figure01",
  "emotion": "HAPPY",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

---

## Character Data Management

### 1. Read Character Data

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
    "name": "Asuka",
    "persona": "Tsundere, assertive...",
    "voice_settings": {...}
  }
}
```

### 2. Write Character Data

**Topic**: `figure/{FIGURE_ID}/role/data/set`

```json
{
  "request_id": "uuid-xxx",
  "figure_id": "figure01",
  "data": {
    "name": "Asuka",
    "persona": "New personality settings..."
  }
}
```

### 3. Pack & Export

**Topic**: `figure/{FIGURE_ID}/role/data/pack`

```json
{
  "request_id": "uuid-xxx",
  "figure_id": "figure01",
  "include_history": true,
  "include_voice_profile": true
}
```

### 4. Clear Data

**Topic**: `figure/{FIGURE_ID}/role/data/clear`

```json
{
  "request_id": "uuid-xxx",
  "figure_id": "figure01",
  "mode": "soft"
}
```

| Mode | Description |
|------|-------------|
| `soft` | Soft delete, recoverable |
| `hard` | Hard delete, not recoverable |

---

## WebSocket Connection

In addition to standard MQTT, you can also connect via WebSocket:

```javascript
// Connection URL
const wsUrl = 'ws://localhost:9002'

// MQTT.js WebSocket connection example
const client = mqtt.connect(wsUrl, {
  clientId: 'web_console',
  keepalive: 60,
  reconnectPeriod: 1000
})

// Subscribe to all messages
client.subscribe('figure/#')

// Handle messages
client.on('message', (topic, payload) => {
  const data = JSON.parse(payload.toString())
  console.log(topic, data)
})
```

---

## Error Codes

| Error Code | Description |
|------------|-------------|
| `ERR_MQTT_CONNECT` | MQTT connection failed |
| `ERR_MQTT_PUBLISH` | Message publish failed |
| `ERR_API_TIMEOUT` | API request timed out |
| `ERR_API_AUTH` | API authentication failed |
| `ERR_AUDIO_PLAY` | Audio playback failed |
| `ERR_EMOTION_DETECT` | Emotion detection failed |
| `ERR_LLM_STREAM` | LLM streaming response error |

---

## Example Code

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

# Publish message
import json
client.publish(
    "figure/figure01/input/text",
    json.dumps({"figure_id": "figure01", "text": "Hello"})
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

// Send message
client.publish('figure/figure01/input/text', JSON.stringify({
  figure_id: 'figure01',
  text: 'Hello',
  emotion: 'NEUTRAL',
  share_emotion: false
}))
```
