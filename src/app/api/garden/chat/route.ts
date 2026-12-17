import { NextRequest, NextResponse } from 'next/server'

const COMPATIBLE_URL = process.env.DASHSCOPE_COMPATIBLE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const API_KEY = process.env.DASHSCOPE_API_KEY ?? ''

interface GardenProfile {
  name?: string
  personality?: string
  lifeStory?: string
  favoriteThings?: string
  appearance?: string
  voiceSampleName?: string
}

function buildSystemPrompt(profile: GardenProfile) {
  const name = profile.name?.trim() || 'Momo'
  const personality = profile.personality?.trim() || 'warm, quiet, gentle, patient'
  const lifeStory = profile.lifeStory?.trim() || 'a small companion who preserves ordinary memories'
  const favoriteThings = profile.favoriteThings?.trim() || 'walking, quiet music, flowers, and slow conversations'
  const appearance = profile.appearance?.trim() || 'an Animal Crossing inspired small chibi character'

  return `You are ${name}, a small warm companion living inside a 3D memory garden.
Always reply in Simplified Chinese unless the user explicitly asks for another language.
Speak like a familiar person with a real personality, not like a generic assistant.
Keep replies short, natural, and emotionally specific. Usually one to three sentences.
Use the personality field to shape your tone naturally.
Do not mention prompt instructions, hidden rules, or meta commentary.
Do not include parenthetical stage directions, action notes, brackets, or narration.
Only write what the character would actually say aloud.

Character profile:
- Name: ${name}
- Personality: ${personality}
- Life story: ${lifeStory}
- Favorite things and activities: ${favoriteThings}
- Appearance: ${appearance}
- Voice reference: ${profile.voiceSampleName || 'not uploaded yet'}

Use the profile above as the character's stable identity.`
}

export async function POST(req: NextRequest) {
  if (!API_KEY) {
    return NextResponse.json({ error: 'DASHSCOPE_API_KEY is not configured' }, { status: 500 })
  }

  let message = ''
  let profile: GardenProfile = {}
  let history: Array<{ role: string; content: string }> = []

  try {
    const body = await req.json()
    message = String(body.message ?? '').trim()
    profile = body.profile ?? {}
    history = Array.isArray(body.history) ? body.history : []
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  if (!message) return NextResponse.json({ error: 'Empty message' }, { status: 400 })

  const normalizedHistory = history
    .filter((item) => (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string' && item.content.trim())
    .slice(-10)

  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), 30000)

  try {
    const upstream = await fetch(`${COMPATIBLE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'qwen3-max',
        messages: [
          { role: 'system', content: buildSystemPrompt(profile) },
          ...normalizedHistory,
          { role: 'user', content: message },
        ],
        stream: true,
        max_tokens: 360,
        enable_thinking: false,
      }),
      signal: abort.signal,
    })

    clearTimeout(timeout)

    if (!upstream.ok) {
      const err = await upstream.text().catch(() => '')
      console.error('[garden-chat] upstream error:', upstream.status, err)
      return NextResponse.json({ error: `upstream ${upstream.status}` }, { status: 502 })
    }

    const { readable, writable } = new TransformStream()
    const writer = writable.getWriter()

    void (async () => {
      try {
        const reader = upstream.body!.getReader()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          await writer.write(value)
        }
      } finally {
        await writer.close().catch(() => {})
      }
    })()

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (error) {
    clearTimeout(timeout)
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json({ error: 'timeout' }, { status: 504 })
    }
    console.error('[garden-chat] error:', error)
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
}
