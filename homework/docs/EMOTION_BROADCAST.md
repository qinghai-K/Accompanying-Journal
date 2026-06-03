# Emotion broadcast (opt-in, room-scoped)

After emotion detection, the backend always publishes to **`figure/{FIGURE_ID}/emotion/user`** (unchanged).

If the **server-resolved** preference is “share enabled” **and** a **sanitized `room_id`** exists, it also publishes to:

**`figure/{FIGURE_ID}/room/{room_id}/emotion/broadcast`**

Only clients subscribed to that room topic receive the broadcast.

## Input fields (`figure/{FIGURE_ID}/input/text`)

| Field | Type | Behavior |
|-------|------|----------|
| `share_emotion` | boolean or omit | If present, updates stored default for `(user_id, figure_id)` and applies this turn. If omitted, use stored default (new users: **false**). |
| `room_id` | string or omit | Non-empty: sanitize and store as default room, use for this turn. Empty string `""`: clear stored default room. Omit: keep previous default. |
| `share_anonymous` | boolean or omit | Same pattern for “anonymous broadcast” default. |

`user_id` / `session_id` follow existing multi-session rules. If `user_id` is omitted, it falls back to `figure_id` for preference storage.

### Sanitization

`room_id` is reduced to `[A-Za-z0-9_-]`, max length **64**. Invalid input does not replace a previously valid stored room.

## Broadcast payload (JSON)

Example (non-anonymous):

```json
{
  "figure_id": "figure01",
  "room_id": "team-a",
  "emotion": "sad",
  "confidence": 0.86,
  "timestamp": 1712560000.12,
  "session_id": "sess-1",
  "anonymous": false,
  "user_id": "alice",
  "source_text": "I feel really down today."
}
```

If `anonymous` is `true`: `user_id` is `null`, `source_text` is `""`. `source_text` is truncated to 200 characters when not anonymous.

## Persistence

Table **`emotion_share_preference`** (SQLite): one row per `(user_id, figure_id)` with `share_default`, `default_room_id`, `anonymous_default`.

## Manual test (on / off)

1. Run Mosquitto and `python -m app.main`.
2. Subscribe to `figure/figure01/room/demo/emotion/broadcast` (adjust `FIGURE_ID` in `.env` if needed).
3. Publish `input/text` with `user_id`, `share_emotion: true`, `room_id: "demo"` → expect a message on the broadcast topic after `emotion/user`.
4. Publish with `share_emotion: false` → expect **no** broadcast (only `emotion/user`).
5. Omit `room_id` and clear DB row or use `room_id: ""` so no room is stored → with `share_emotion: true`, expect **no** broadcast (room required).

## Trust model

The backend applies rules on the server using MQTT payloads and SQLite. This repo does not implement cryptographic client authentication; treat payloads as advisory unless you add auth.

## Related MQTT-only features

This repo also provides MQTT features to support “others can comfort the user” flows:

- **Room presence**:
  - publish: `figure/{FIGURE_ID}/room/join`, `figure/{FIGURE_ID}/room/leave`
  - subscribe: `figure/{FIGURE_ID}/room/{room_id}/presence`
- **Comfort relay**:
  - publish: `figure/{FIGURE_ID}/comfort/send` (payload includes `room_id`)
  - subscribe: `figure/{FIGURE_ID}/room/{room_id}/comfort/message`
- **Emotion history**:
  - publish: `figure/{FIGURE_ID}/emotion/history/get` (payload includes `room_id`, `request_id`)
  - subscribe: `figure/{FIGURE_ID}/emotion/history/response`
