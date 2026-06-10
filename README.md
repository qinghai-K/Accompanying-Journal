# Emo Note

Emo Note is a memory companion built with Next.js. The idea is simple: a photo, a short voice message, or a song can become part of a small emotional memory space. The app turns uploaded photos into particle scenes, lets the user talk with a companion, saves memories into a gallery, and includes a music radio and a small companion garden.

This is a course project prototype, so most data is kept locally in the browser. External AI, speech, music, and digital-human services need their own API keys.

## What is inside

- **Main memory room**: upload a photo, generate a 3D particle scene, and talk with the assistant.
- **Memory gallery**: review saved memories, images, diary text, and conversation records.
- **Memory garden**: talk with a small companion character, upload a photo reference, and optionally use a voice sample with CosyVoice.
- **Moonbeat music radio**: search songs, load playlists, play music, and show lyrics through NetEase Cloud Music routes.
- **Digital human entry**: connects to Xingyun SDK settings when credentials are available.
- **Mood and capsule pages**: simple mood review and future-memory capsule flows.
- **Voice flow**: microphone capture, ASR, streaming chat, and TTS playback.

## Tech stack

- Next.js App Router
- React and TypeScript
- Three.js, React Three Fiber, Drei
- Zustand for client state
- DashScope-compatible LLM and vision routes
- MIMO TTS and local CosyVoice clone route
- NetEase Cloud Music API / CLI integration
- A small WebSocket gateway for voice interaction

## Project structure

```text
src/app              Pages and API routes
src/components       UI, 3D scenes, music, garden, gallery, voice controls
src/hooks            Upload and first-reply flows
src/lib              Image, math, NetEase, quality and layout helpers
src/services         Audio capture, gateway client, TTS and voice orchestration
src/stores           Zustand stores
src/workers          AudioWorklet processor
gateway              Local WebSocket gateway
public               Static assets, workers and 3D models
scripts              Local startup scripts
```

## Run locally

Install dependencies:

```bash
npm install
cd gateway
npm install
cd ..
```

Create `.env.local` from the example file:

```bash
cp .env.local.example .env.local
```

Then fill in the keys you need. The app can open without every service configured, but speech, image analysis, music login, and the digital human page depend on their own services.

Real API keys, local `.env.local` files, and NetEase login data are not included in this repository.

Start the web app and gateway together:

```bash
npm run dev:all
```

Or start only the web app:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

On Windows, `start-emo-note.bat` can be used for the local demo setup. It clears the old Next.js cache, starts the gateway, tries to start the local CosyVoice service, and opens the app.

## Environment variables

The project reads these from `.env.local`.

```text
DASHSCOPE_API_KEY=
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com
DASHSCOPE_COMPATIBLE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1

NEXT_PUBLIC_GATEWAY_WS_URL=ws://127.0.0.1:8080

NEXT_PUBLIC_XINGYUN_APP_ID=
XINGYUN_APP_SECRET=
NEXT_PUBLIC_XINGYUN_SDK_URL=
NEXT_PUBLIC_XINGYUN_GATEWAY_SERVER=

NETEASE_MUSIC_BASE_URL=https://openapi.music.163.com
NETEASE_MUSIC_APP_ID=
NETEASE_MUSIC_APP_SECRET=
NETEASE_MUSIC_REDIRECT_URI=http://localhost:3000
NETEASE_MUSIC_ACCESS_TOKEN=
```

CosyVoice is optional. By default the app looks for it at:

```text
http://127.0.0.1:50002
```

The local route used by the app is `/api/tts`; when a garden voice sample is provided, it sends the request to the local CosyVoice clone endpoint.

## Useful scripts

```bash
npm run dev        # start Next.js
npm run gateway    # start the voice WebSocket gateway
npm run dev:all    # start both
npm run build      # production build check
npm run clean      # remove .next
```

## Main routes

```text
/             Main memory room
/studio       Photo, voice and memory creation page
/gallery      Memory gallery
/garden       Companion garden
/demo         Digital human page
/capsule      Future memory capsule
/mood         Mood review
```

## Notes

This project is for memory recording and emotional interaction experiments. It is not a medical tool. Voice cloning should only be used with permission from the person whose voice is being used.
