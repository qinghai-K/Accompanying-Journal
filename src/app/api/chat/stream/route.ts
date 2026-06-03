import { NextRequest, NextResponse } from 'next/server'

const COMPATIBLE_URL = process.env.DASHSCOPE_COMPATIBLE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const API_KEY = process.env.DASHSCOPE_API_KEY ?? ''

const SYSTEM_PROMPT = `You are "Stardust", a gentle emotional companion.
Speak naturally and warmly, like a familiar friend.
Keep replies concise and heartfelt, no more than three sentences.
Do not sound like customer service.
Always reply in English.`

const MEMORY_PROMPT = `Treat conversation history as one continuous memory, even if earlier turns were in another language. Understand prior turns, then reply naturally in English.`

export async function POST(req: NextRequest) {
  if (!API_KEY) {
    return NextResponse.json({ error: 'DASHSCOPE_API_KEY is not configured' }, { status: 500 })
  }

  let message = ''
  let history: Array<{ role: string; content: string }> = []

  try {
    const body = await req.json()
    message = String(body.message ?? '')
    history = Array.isArray(body.history) ? body.history : []
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  if (!message.trim()) {
    return NextResponse.json({ error: 'Empty message' }, { status: 400 })
  }

  const normalizedHistory = history
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12)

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
          { role: 'system', content: `${SYSTEM_PROMPT}\n\n${MEMORY_PROMPT}` },
          ...normalizedHistory,
          { role: 'user', content: message },
        ],
        stream: true,
        max_tokens: 512,
        enable_thinking: false,
      }),
      signal: abort.signal,
    })

    clearTimeout(timeout)

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '')
      console.error(`[chat] upstream error ${upstream.status}:`, errText)
      if (upstream.status === 401 || upstream.status === 403) {
        return NextResponse.json({ error: 'API key is invalid or unauthorized' }, { status: upstream.status })
      }
      if (upstream.status === 429) {
        return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
      }
      return NextResponse.json({ error: `Upstream service error (${upstream.status})` }, { status: 502 })
    }

    const { readable, writable } = new TransformStream()
    const writer = writable.getWriter()
    const encoder = new TextEncoder()

    void (async () => {
      try {
        const reader = upstream.body!.getReader()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          await writer.write(value)
        }
      } catch {
        await writer.write(encoder.encode(`data: {"error":"stream error"}\n\n`)).catch(() => {})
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
  } catch (e) {
    clearTimeout(timeout)
    if (e instanceof Error && e.name === 'AbortError') {
      return NextResponse.json({ error: 'Request timed out' }, { status: 504 })
    }
    console.error('[chat] fetch error:', e)
    return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 })
  }
}
