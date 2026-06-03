import { NextRequest, NextResponse } from 'next/server'

const COMPATIBLE_URL = process.env.DASHSCOPE_COMPATIBLE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const API_KEY = process.env.DASHSCOPE_API_KEY ?? ''

const ANALYZE_SYSTEM = `You are an assistant specialized in emotional image interpretation.
The user uploaded an image. Observe it carefully, then return the analysis strictly as JSON.

Return only this JSON shape and no extra text:
{
  "imageSummary": "a brief one-sentence image summary",
  "visualElements": ["visual element 1", "visual element 2", "visual element 3"],
  "inferredEmotion": "the emotion the uploader may be carrying",
  "moodTags": ["emotion tag 1", "emotion tag 2"],
  "memoryTone": "the memory tone evoked by the image",
  "diarySeed": "a poetic but natural diary-opening image or feeling"
}`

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
          { role: 'system', content: ANALYZE_SYSTEM },
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: imageUrl } },
              { type: 'text', text: 'Analyze this image and return JSON.' },
            ],
          },
        ],
        stream: false,
        max_tokens: 300,
      }),
      signal: abort.signal,
    })

    clearTimeout(timeout)

    if (!upstream.ok) {
      const err = await upstream.text().catch(() => '')
      console.error('[image-analyze] upstream error:', upstream.status, err)
      return NextResponse.json({ error: `upstream ${upstream.status}` }, { status: 502 })
    }

    const data = await upstream.json()
    const raw = data.choices?.[0]?.message?.content ?? ''
    const jsonMatch = raw.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      console.error('[image-analyze] no JSON in response:', raw)
      return NextResponse.json({ error: 'parse failed' }, { status: 502 })
    }

    return NextResponse.json(JSON.parse(jsonMatch[0]))
  } catch (e) {
    clearTimeout(timeout)
    if (e instanceof Error && e.name === 'AbortError') {
      return NextResponse.json({ error: 'timeout' }, { status: 504 })
    }
    console.error('[image-analyze] error:', e)
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
}
