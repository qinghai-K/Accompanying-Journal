# Emo Note - Stardust Memory

AI-powered emotional memory companion built with Next.js, React, Three.js, real ASR/TTS services, and a local CosyVoice voice-clone path.

## Overview

Emo Note lets users upload photos, talk with an AI companion, save emotional memories, revisit them in a gallery, explore a companion garden, track mood changes, play music through Moonbeat, and create future memory capsules.

## Core Features

1. Photo-to-particle memory scene powered by Three.js and React Three Fiber.
2. Image-first AI reply with multimodal analysis and streaming text.
3. Voice conversation through microphone capture, ASR, LLM response, and TTS playback.
4. Memory gallery for saved photos, conversations, diary text, and playback.
5. Companion garden with a customizable character, profile memory, interaction bubbles, and CosyVoice clone playback after voice upload.
6. Moonbeat music radio with NetEase Cloud Music integration, search, playlists, playback controls, queue state, and lyrics.
7. Mood trace for emotional trend review and gentle healing suggestions.
8. Memory capsule for sealing photos, voice, text, and character conversations until a future date.
9. Emotional coach page with a digital-human style voice interaction flow.

## Tech Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Framework | Next.js App Router, React, TypeScript | Main web app and API routes |
| 3D | Three.js, React Three Fiber, Drei | Particle scene and companion garden |
| State | Zustand | Session, memory, particle, garden, voice state |
| Storage | localStorage / browser-side persistence | Prototype memory persistence |
| AI | DashScope-compatible LLM and vision model routes | Image analysis, chat, diary, suggestions |
| ASR | Real ASR API through gateway or HTTP fallback | Voice transcription |
| TTS | MIMO API and local CosyVoice clone service | Default voice and garden cloned voice |
| Music | NetEase Cloud Music OpenAPI / CLI path | Login, search, playlists, playback |
| Gateway | Node.js + WebSocket | Low-latency voice control path |

## Project Structure

```text
src/app                  Next.js pages and API routes
src/components           UI, voice, gallery, music, garden and 3D components
src/hooks                Image upload and first-reply orchestration
src/lib                  Image, math, Three.js, NetEase and layout helpers
src/services             Audio capture, gateway client, voice orchestration, TTS
src/stores               Zustand stores
src/workers              AudioWorklet processor
gateway/src              WebSocket gateway service
public                   Static public assets and workers
scripts                  Local startup scripts
```

## Quick Start

```bash
npm install
cd gateway
npm install
cd ..
npm run dev:all
```

For the full local demo, use:

```bash
start-emo-note.bat
```

The launcher clears `.next`, starts the gateway, starts the local CosyVoice service when available, starts the Next.js app, and opens `http://localhost:3000`.

## Environment Variables

Create `.env.local` in the project root. Required service keys include DashScope-compatible model access, MIMO TTS access, NetEase Cloud Music credentials, and optional Xingyun digital-human credentials.

## Main API Routes

| Route | Purpose |
| --- | --- |
| `/api/image-analyze` | Analyze uploaded image emotion and visual content |
| `/api/image-reply` | Generate the first emotional reply for a photo |
| `/api/chat/stream` | Stream LLM chat responses |
| `/api/diary` | Generate an emotional diary entry |
| `/api/tts` | Synthesize speech with MIMO or CosyVoice clone path |
| `/api/asr` | Transcribe voice input |
| `/api/asr-correct` | Correct ASR text using context |
| `/api/garden/chat` | Generate companion garden character replies |
| `/api/moonbeat` | Generate music-radio recommendations |
| `/api/netease/*` | NetEase Cloud Music integration routes |
| `/api/xingyun-token` | Fetch digital-human SDK credentials |

## Notes

This is an emotional-support and memory-preservation prototype, not a medical diagnosis tool. Voice cloning should only be used with explicit user authorization and clear consent.
