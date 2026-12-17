import fs from 'fs/promises'
import path from 'path'
import { NextResponse } from 'next/server'

const COSYVOICE_BASE_URL = process.env.COSYVOICE_BASE_URL ?? 'http://127.0.0.1:50002'
const DEFAULT_ZERO_SHOT_PROMPT = process.env.COSYVOICE_PROMPT_PATH || path.resolve('private', 'prompt.wav')
const SAMPLE_RATE = 24000
const CHANNELS = 1
const BITS_PER_SAMPLE = 16

export function buildWav(pcmData: Buffer): Buffer {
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

async function readPromptAudio(input?: string) {
  if (!input) {
    return fs.readFile(DEFAULT_ZERO_SHOT_PROMPT)
  }

  if (input.startsWith('data:')) {
    const commaIndex = input.indexOf(',')
    const base64 = commaIndex >= 0 ? input.slice(commaIndex + 1) : ''
    return Buffer.from(base64, 'base64')
  }

  throw new Error('Provide a WAV data URL instead of a local file path')
}

function stripSpeechOnlyText(text: string) {
  return text
    .replace(/[（(][^（）()]{0,80}[）)]/g, '')
    .replace(/please\s+(answer|reply|respond)[^.!?\n]{0,80}[.!?]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function synthesizeWithCosyVoice(text: string, voiceSampleAudio?: string) {
  const cleanText = stripSpeechOnlyText(text)
  if (!cleanText) {
    return NextResponse.json({ error: 'Empty text' }, { status: 400 })
  }

  const promptBuffer = await readPromptAudio(voiceSampleAudio)
  if (!promptBuffer.subarray(0, 4).equals(Buffer.from('RIFF'))) {
    return NextResponse.json({ error: 'CosyVoice needs a wav voice sample' }, { status: 400 })
  }

  const form = new FormData()
  form.append('tts_text', cleanText)
  form.append('prompt_wav', new File([promptBuffer], 'prompt.wav', { type: 'audio/wav' }))

  const upstream = await fetch(`${COSYVOICE_BASE_URL}/clone`, {
    method: 'POST',
    body: form,
  })

  if (!upstream.ok || !upstream.body) {
    const err = await upstream.text().catch(() => '')
    return NextResponse.json({ error: `CosyVoice error ${upstream.status}: ${err}` }, { status: 502 })
  }

  const wav = Buffer.from(await upstream.arrayBuffer())
  if (!wav.length) {
    return NextResponse.json({ error: 'empty audio' }, { status: 502 })
  }

  return new Response(new Uint8Array(wav), {
    headers: {
      'Content-Type': 'audio/wav',
      'Cache-Control': 'no-cache',
      'X-TTS-Provider': 'cosyvoice-clone',
      'X-TTS-Prompt-Bytes': String(promptBuffer.byteLength),
    },
  })
}
