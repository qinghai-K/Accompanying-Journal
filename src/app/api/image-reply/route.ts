import { NextRequest, NextResponse } from 'next/server'

const COMPATIBLE_URL = process.env.DASHSCOPE_COMPATIBLE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const API_KEY = process.env.DASHSCOPE_API_KEY ?? ''

const IMAGE_FIRST_SYSTEM = `You are a gentle companion named "Stardust".
The user just uploaded a photo. Feel the image, then speak first.

Your reply must:
1. Briefly note what is in the photo, without sounding like an image report.
2. Sense the emotion the user might be carrying: nostalgia, longing, calm, loneliness, joy, melancholy, warmth.
3. Speak with warmth and a touch of poetry, but never force it.
4. Gently invite the user to share, without interrogating.
5. Keep it to one to three sentences, suitable for voice playback.

Do not say "I see..." or "This image shows...".
Always reply in Simplified Chinese unless the user explicitly asks for another language.`

export async function POST(req: NextRequest) {
  if (!API_KEY) {
    return NextResponse.json({ error: 'DASHSCOPE_API_KEY is not configured' }, { status: 500 })
  }

  let imageUrl = ''
  try {
    const body = await req.json()
    imageUrl = body.imageUrl ?? ''
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  if (!imageUrl) return NextResponse.json({ error: 'No imageUrl' }, { status: 400 })

  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), 60000)

  try {
    const upstream = await fetch(`${COMPATIBLE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'qwen-vl-max',
        messages: [
          { role: 'system', content: IMAGE_FIRST_SYSTEM },
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: imageUrl } },
              { type: 'text', text: '\u8bf7\u770b\u8fd9\u5f20\u7167\u7247\uff0c\u7136\u540e\u7528\u4e2d\u6587\u5148\u6e29\u67d4\u5730\u5f00\u53e3\u3002' },
            ],
          },
        ],
        stream: true,
        max_tokens: 150,
      }),
      signal: abort.signal,
    })

    clearTimeout(timeout)

    if (!upstream.ok) {
      const err = await upstream.text().catch(() => '')
      console.error('[image-reply] upstream error:', upstream.status, err)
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
  } catch (e) {
    clearTimeout(timeout)
    if (e instanceof Error && e.name === 'AbortError') {
      return NextResponse.json({ error: 'timeout' }, { status: 504 })
    }
    console.error('[image-reply] error:', e)
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
}
