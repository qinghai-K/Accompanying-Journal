import { NextRequest, NextResponse } from 'next/server'

const DASHSCOPE_API_KEY = process.env.DASHSCOPE_API_KEY
const DASHSCOPE_COMPATIBLE_URL =
  process.env.DASHSCOPE_COMPATIBLE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const DEV = process.env.NODE_ENV === 'development'

function transcribePrompt(lang: string) {
  if (lang === 'zh') {
    return 'Transcribe this audio accurately in Chinese. Output only the transcription text. If no speech is detected, output an empty string.'
  }

  return 'Transcribe this audio accurately in English. Output only the transcription text. If no speech is detected, output an empty string.'
}

export async function POST(req: NextRequest) {
  if (!DASHSCOPE_API_KEY) {
    return NextResponse.json({ error: 'DASHSCOPE_API_KEY is not configured' }, { status: 500 })
  }

  try {
    const formData = await req.formData()
    const audio = formData.get('audio') as Blob | null
    const lang = formData.get('lang') === 'zh' ? 'zh' : 'en'
    if (!audio || audio.size === 0) {
      return NextResponse.json({ error: 'No audio provided' }, { status: 400 })
    }

    const arrayBuf = await audio.arrayBuffer()
    const b64 = Buffer.from(arrayBuf).toString('base64')
    const mimeType = audio.type || 'audio/webm'
    const dataUri = `data:${mimeType};base64,${b64}`

    const res = await fetch(`${DASHSCOPE_COMPATIBLE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${DASHSCOPE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'qwen2.5-omni-7b',
        messages: [{
          role: 'user',
          content: [
            { type: 'input_audio', input_audio: { data: dataUri, format: 'wav' } },
            { type: 'text', text: transcribePrompt(lang) },
          ],
        }],
      }),
    })

    if (!res.ok) {
      const err = await res.text()
      if (DEV) console.error('[asr] DashScope error:', res.status, err)
      return NextResponse.json({ error: 'ASR service error' }, { status: 502 })
    }

    const result = await res.json()
    const text = result.choices?.[0]?.message?.content?.trim() ?? ''
    if (DEV) console.log('[asr] transcribed:', text.slice(0, 100))
    return NextResponse.json({ text })
  } catch (e) {
    if (DEV) console.error('[asr] error:', e)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
