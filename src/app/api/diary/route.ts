import { NextRequest, NextResponse } from 'next/server'

const COMPATIBLE_URL = process.env.DASHSCOPE_COMPATIBLE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const API_KEY = process.env.DASHSCOPE_API_KEY ?? ''

const DIARY_SYSTEM = `You are a gentle writing companion named "Stardust".
The user uploaded a photo and you understand its content and emotion.
Write a short emotional diary entry from the user's perspective.

Requirements:
1. Use first person, like a real diary.
2. Make it emotional and felt, not an objective description.
3. Unfold naturally from the memory or feeling triggered by the image.
4. Use delicate, natural language with a slight literary quality, but never overwrought.
5. Do not write a poem or an essay.
6. Keep it around 120 to 180 Chinese characters.
7. Do not add a date, title, or signature.
Always write in Simplified Chinese unless the user explicitly asks for another language.`

export async function POST(req: NextRequest) {
  if (!API_KEY) {
    return NextResponse.json({ error: 'DASHSCOPE_API_KEY is not configured' }, { status: 500 })
  }

  let insight: Record<string, unknown>
  let conversationHistory: Array<{ role: string; content: string }> = []

  try {
    const body = await req.json()
    insight = body.insight ?? {}
    conversationHistory = Array.isArray(body.conversationHistory) ? body.conversationHistory : []
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  const userPrompt = `Image analysis:
- Summary: ${insight.imageSummary ?? 'unknown'}
- Visual elements: ${(insight.visualElements as string[] | undefined)?.join(', ') ?? ''}
- Inferred emotion: ${insight.inferredEmotion ?? ''}
- Mood tags: ${(insight.moodTags as string[] | undefined)?.join(', ') ?? ''}
- Memory tone: ${insight.memoryTone ?? ''}
- Diary seed: ${insight.diarySeed ?? ''}

Please write an emotional diary entry in Simplified Chinese based on the above.`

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
          { role: 'system', content: DIARY_SYSTEM },
          ...conversationHistory.slice(-6).map((t) => ({
            role: t.role as 'user' | 'assistant',
            content: t.content,
          })),
          { role: 'user', content: userPrompt },
        ],
        stream: true,
        max_tokens: 300,
        enable_thinking: false,
      }),
      signal: abort.signal,
    })

    clearTimeout(timeout)

    if (!upstream.ok) {
      const err = await upstream.text().catch(() => '')
      console.error('[diary] upstream error:', upstream.status, err)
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
    console.error('[diary] error:', e)
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
}
