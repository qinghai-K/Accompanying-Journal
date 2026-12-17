import { NextRequest, NextResponse } from 'next/server'
import { getPrivateRoaming, searchMusic } from '@/lib/netease/client'
import type { NetEaseTrack } from '@/lib/netease/types'

const COMPATIBLE_URL = process.env.DASHSCOPE_COMPATIBLE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const API_KEY = process.env.DASHSCOPE_API_KEY ?? ''

interface Track {
  id?: string
  title: string
  artist: string
  duration: number
  cue: string
  coverUrl?: string
  audioUrl?: string
}

interface PickedTrack {
  track: Track
  configured: boolean
  source: string
  error?: string
}

const fallbackTracks: Track[] = [
  { title: 'If', artist: 'Bread', duration: 194, cue: 'Quiet acoustic warmth for a late-night room.' },
  { title: 'Fade Into You', artist: 'Mazzy Star', duration: 296, cue: 'Soft reverb, slow moonlight, and a drifting mood.' },
  { title: 'Wicked Game', artist: 'Chris Isaak', duration: 289, cue: 'Slow, cool, and cinematic.' },
  { title: 'The Night We Met', artist: 'Lord Huron', duration: 208, cue: 'Good for memory, walking, and gentle longing.' },
  { title: 'Nude', artist: 'Radiohead', duration: 255, cue: 'Light, restrained, and almost weightless.' },
]

function pickFallbackTrack(prompt: string) {
  const lower = prompt.toLowerCase()
  if (lower.includes('rain')) return fallbackTracks[1]
  if (lower.includes('night')) return fallbackTracks[2]
  if (lower.includes('memory')) return fallbackTracks[3]
  if (lower.includes('quiet')) return fallbackTracks[4]
  return fallbackTracks[Math.abs(prompt.length) % fallbackTracks.length]
}

function toTrack(track: NetEaseTrack): Track {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    duration: track.duration,
    cue: track.cue ?? 'A candidate song from NetEase Cloud Music.',
    coverUrl: track.coverUrl,
    audioUrl: track.audioUrl,
  }
}

async function pickNetEaseTrack(prompt: string): Promise<PickedTrack> {
  const search = await searchMusic(prompt, 8)
  if (search.configured && search.data?.songs?.length) {
    return { track: toTrack(search.data.songs[0]), configured: true, source: 'netease-cloud-search' }
  }

  const roaming = await getPrivateRoaming(8)
  if (roaming.configured && roaming.data?.length) {
    return { track: toTrack(roaming.data[0]), configured: true, source: 'netease-cloud-private-roaming' }
  }

  return {
    track: pickFallbackTrack(prompt),
    configured: Boolean(search.configured || roaming.configured),
    source: 'local-fallback',
    error: search.error ?? roaming.error,
  }
}

async function askBrain(prompt: string, track: Track) {
  const fallback = `\u6211\u61c2\u8fd9\u4e2a\u6c1b\u56f4\u3002\u5148\u542c ${track.artist} \u7684\u300a${track.title}\u300b\u5427\uff0c${track.cue}`
  if (!API_KEY) return fallback

  try {
    const res = await fetch(`${COMPATIBLE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'qwen3-max',
        messages: [
          {
            role: 'system',
            content: 'You are Moonbeat, a concise late-night music radio assistant. Reply in Simplified Chinese unless the user explicitly asks for another language. Recommend one song from the candidate and explain why in one or two short sentences. Do not mention implementation details. Keep song and artist names unchanged.',
          },
          {
            role: 'user',
            content: `User intent: ${prompt}\nCandidate song: ${track.title} - ${track.artist}\nSong cue: ${track.cue}`,
          },
        ],
        stream: false,
        max_tokens: 160,
        enable_thinking: false,
      }),
    })
    if (!res.ok) throw new Error(`brain ${res.status}`)
    const data = await res.json()
    return (data.choices?.[0]?.message?.content ?? '').trim() || fallback
  } catch {
    return fallback
  }
}

export async function POST(req: NextRequest) {
  let prompt = ''

  try {
    const body = await req.json()
    prompt = String(body.prompt ?? '').trim()
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  if (!prompt) return NextResponse.json({ error: 'Empty prompt' }, { status: 400 })

  const music = await pickNetEaseTrack(prompt)
  const reply = await askBrain(prompt, music.track)

  return NextResponse.json({
    reply,
    track: music.track,
    music,
    actions: [
      'brain:dashscope-compatible',
      `music:${music.source}`,
      'tts:mimo',
      'speaker:ncm-cli',
    ],
  })
}
