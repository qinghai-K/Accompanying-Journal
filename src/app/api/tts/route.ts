import { NextRequest, NextResponse } from 'next/server'
import { synthesizeWithCosyVoice } from './cosyvoice'

const MIMO_BASE_URL = process.env.MIMO_BASE_URL ?? 'https://api.xiaomimimo.com/v1'
const MIMO_API_KEY = process.env.MIMO_API_KEY ?? ''
const MIMO_TTS_VOICE = process.env.MIMO_TTS_VOICE ?? 'default_zh'
const TTS_MODEL = 'mimo-v2-tts'
const TTS_ENDPOINT = `${MIMO_BASE_URL}/chat/completions`
const SAMPLE_RATE = 24000
const CHANNELS = 1
const BITS_PER_SAMPLE = 16
type Lang = 'zh' | 'en'

function buildWav(pcmData: Buffer): Buffer {
  const dataSize = pcmData.byteLength
  const wav = Buffer.alloc(44 + dataSize)
  wav.write('RIFF', 0, 'ascii'); wav.writeUInt32LE(36 + dataSize, 4)
  wav.write('WAVE', 8, 'ascii'); wav.write('fmt ', 12, 'ascii')
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(CHANNELS, 22); wav.writeUInt32LE(SAMPLE_RATE, 24)
  wav.writeUInt32LE(SAMPLE_RATE * CHANNELS * (BITS_PER_SAMPLE / 8), 28)
  wav.writeUInt16LE(CHANNELS * (BITS_PER_SAMPLE / 8), 32)
  wav.writeUInt16LE(BITS_PER_SAMPLE, 34)
  wav.write('data', 36, 'ascii'); wav.writeUInt32LE(dataSize, 40)
  pcmData.copy(wav, 44)
  return wav
}

function cleanSpeechText(text: string) {
  return text
    .replace(/[（(][^（）()]{0,80}[）)]/g, '')
    .replace(/please\s+(answer|reply|respond)[^.!?\n]{0,80}[.!?]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

async function synthesizeMimoTts(text: string, lang: Lang) {
  if (!MIMO_API_KEY) {
    return NextResponse.json({ error: 'MIMO_API_KEY is not configured' }, { status: 500 })
  }

  let upstream: Response
  try {
    upstream = await fetch(TTS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': MIMO_API_KEY,
        Authorization: `Bearer ${MIMO_API_KEY}`,
      },
      body: JSON.stringify({
        model: TTS_MODEL,
        messages: [{ role: 'assistant', content: cleanSpeechText(text) }],
        audio: { format: 'pcm16', voice: MIMO_TTS_VOICE },
        stream: true,
      }),
    })
  } catch (error) {
    console.error('[tts] mimo fetch failed:', error)
    return NextResponse.json({ error: 'TTS upstream is unreachable' }, { status: 502 })
  }

  if (!upstream.ok || !upstream.body) {
    const err = await upstream.text().catch(() => '')
    return NextResponse.json({ error: `TTS error ${upstream.status}: ${err}` }, { status: 502 })
  }

  const reader = upstream.body.getReader()
  const decoder = new TextDecoder()
  const pcmChunks: Buffer[] = []
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (!data || data === '[DONE]') continue
      try {
        const audioData: string | undefined = JSON.parse(data)?.choices?.[0]?.delta?.audio?.data
        if (audioData) pcmChunks.push(Buffer.from(audioData, 'base64'))
      } catch {}
    }
  }

  if (pcmChunks.length === 0) {
    return NextResponse.json({ error: 'empty audio' }, { status: 502 })
  }

  return new Response(new Uint8Array(buildWav(Buffer.concat(pcmChunks))), {
    headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-cache', 'X-TTS-Provider': 'mimo' },
  })
}

export async function POST(req: NextRequest) {
  let text = ''
  let voiceSampleAudio: string | undefined
  let lang: Lang = 'en'

  try {
    const body = await req.json()
    text = String(body.text ?? '').trim()
    voiceSampleAudio = typeof body.voiceSampleAudio === 'string' ? body.voiceSampleAudio : undefined
    lang = body.lang === 'zh' ? 'zh' : 'en'
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  const cleanText = cleanSpeechText(text)
  if (!cleanText) return NextResponse.json({ error: 'Empty text' }, { status: 400 })

  if (voiceSampleAudio) {
    try {
      console.info(`[tts] provider=cosyvoice-clone textLen=${cleanText.length} voiceSampleChars=${voiceSampleAudio.length}`)
      return await synthesizeWithCosyVoice(cleanText, voiceSampleAudio)
    } catch (error) {
      console.error('[tts] cosyvoice failed:', error)
      return NextResponse.json({ error: 'CosyVoice unavailable' }, { status: 502 })
    }
  }

  console.info(`[tts] provider=mimo textLen=${cleanText.length}`)
  return synthesizeMimoTts(cleanText, lang)
}
