import { NextRequest, NextResponse } from 'next/server'

const COMPATIBLE_URL = process.env.DASHSCOPE_COMPATIBLE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const API_KEY = process.env.DASHSCOPE_API_KEY ?? ''

const SYSTEM_PROMPT = `You are "Stardust", a gentle emotional companion.
Speak naturally and warmly in Chinese, like a familiar friend.
Keep replies concise and heartfelt, no more than three sentences.
Do not sound like customer service.
Always reply in Simplified Chinese unless the user explicitly asks for another language.`

const MEMORY_PROMPT = `Treat conversation history as one continuous memory, even if earlier turns were in another language. Understand prior turns, then reply naturally in Simplified Chinese.`

const STREAM_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache',
  'X-Accel-Buffering': 'no',
}

const TEMPORARY_FALLBACK_REPLY =
  '\u6211\u8fd8\u5728\u8fd9\u91cc\u3002\u4e91\u7aef\u6a21\u578b\u73b0\u5728\u54cd\u5e94\u6709\u70b9\u6162\uff0c\u8fd9\u6b21\u6ca1\u6709\u5b8c\u6574\u8bf4\u5b8c\u3002\u8bf7\u8fc7\u51e0\u79d2\u518d\u8bd5\u4e00\u6b21\u3002'

function streamTextResponse(text: string, extraHeaders: Record<string, string> = {}) {
  const payload = JSON.stringify({ choices: [{ delta: { content: text } }] })
  return new Response(`data: ${payload}\n\ndata: [DONE]\n\n`, {
    status: 200,
    headers: { ...STREAM_HEADERS, ...extraHeaders },
  })
}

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
        return streamTextResponse(TEMPORARY_FALLBACK_REPLY, { 'X-Chat-Fallback': 'rate-limited' })
      }
      return streamTextResponse(TEMPORARY_FALLBACK_REPLY, { 'X-Chat-Fallback': `upstream-${upstream.status}` })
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
      headers: STREAM_HEADERS,
    })
  } catch (e) {
    clearTimeout(timeout)
    if (e instanceof Error && e.name === 'AbortError') {
      return streamTextResponse(TEMPORARY_FALLBACK_REPLY, { 'X-Chat-Fallback': 'timeout' })
    }
    console.error('[chat] fetch error:', e)
    return streamTextResponse(TEMPORARY_FALLBACK_REPLY, { 'X-Chat-Fallback': 'unreachable' })
  }
}
