import { NextRequest, NextResponse } from 'next/server'
import {
  createMoodRecord,
  localEmotionFallback,
  type EmotionName,
  type EmotionProbability,
  type MoodSource,
} from '@/lib/mood/fusion'

const HF_MODEL = 'tabularisai/multilingual-emotion-classification'
const HF_URL = `https://api-inference.huggingface.co/models/${HF_MODEL}`
const HF_TOKEN = process.env.HF_TOKEN ?? process.env.HUGGINGFACE_API_KEY ?? ''
const LOCAL_EMOTION_URL = process.env.LOCAL_EMOTION_URL ?? 'http://127.0.0.1:5055/analyze'

const SOURCE_SET = new Set<MoodSource>(['chat', 'garden', 'photo', 'diary', 'music', 'manual'])
const EMOTION_SET = new Set<EmotionName>([
  'anger',
  'contempt',
  'disgust',
  'fear',
  'frustration',
  'gratitude',
  'joy',
  'love',
  'neutral',
  'sadness',
  'surprise',
])

type HfEmotion = {
  label?: string
  score?: number
}

function normalizeLabel(label: string): EmotionName | null {
  const clean = label.toLowerCase().replace(/^label_\d+$/, 'neutral') as EmotionName
  return EMOTION_SET.has(clean) ? clean : null
}

async function classifyWithHuggingFace(text: string): Promise<EmotionProbability[] | null> {
  if (!HF_TOKEN) return null

  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), 15000)

  try {
    const res = await fetch(HF_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${HF_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputs: text, options: { wait_for_model: true } }),
      signal: abort.signal,
    })

    if (!res.ok) {
      const err = await res.text().catch(() => '')
      console.error(`[mood] Hugging Face error ${res.status}:`, err)
      return null
    }

    const data = await res.json()
    const rows: HfEmotion[] = Array.isArray(data?.[0]) ? data[0] : Array.isArray(data) ? data : []
    const emotions = rows
      .map((item) => {
        const label = normalizeLabel(String(item.label ?? ''))
        if (!label) return null
        return { label, score: Number(item.score) || 0 }
      })
      .filter((item): item is EmotionProbability => Boolean(item))

    return emotions.length ? emotions : null
  } catch (error) {
    console.error('[mood] Hugging Face fetch failed:', error)
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function classifyWithLocalModel(text: string): Promise<EmotionProbability[] | null> {
  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), 4000)

  try {
    const res = await fetch(LOCAL_EMOTION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: abort.signal,
    })

    if (!res.ok) return null
    const data = await res.json()
    const rows: HfEmotion[] = Array.isArray(data) ? data : []
    const emotions = rows
      .map((item) => {
        const label = normalizeLabel(String(item.label ?? ''))
        if (!label) return null
        return { label, score: Number(item.score) || 0 }
      })
      .filter((item): item is EmotionProbability => Boolean(item))

    return emotions.length ? emotions : null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export async function POST(req: NextRequest) {
  let text = ''
  let source: MoodSource = 'manual'
  let previousScores: number[] = []

  try {
    const body = await req.json()
    text = String(body.text ?? '').trim()
    source = SOURCE_SET.has(body.source) ? body.source : 'manual'
    previousScores = Array.isArray(body.previousScores)
      ? body.previousScores.map((value: unknown) => Number(value)).filter(Number.isFinite).slice(-12)
      : []
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  if (!text) return NextResponse.json({ error: 'Empty text' }, { status: 400 })

  const localEmotions = await classifyWithLocalModel(text)
  const hfEmotions = localEmotions ? null : await classifyWithHuggingFace(text)
  const usedFallback = !localEmotions && !hfEmotions
  const emotions = localEmotions ?? hfEmotions ?? localEmotionFallback(text)
  const record = createMoodRecord({
    text,
    source,
    emotions,
    previousScores,
    usedFallback,
    model: localEmotions ? 'local-tabularisai/multilingual-emotion-classification' : usedFallback ? 'local-keyword-fallback' : HF_MODEL,
  })

  return NextResponse.json({
    record,
    algorithm: {
      name: 'Mood Trace Fusion',
      inspiredBy: ['DialogueRNN', 'COSMIC', 'AffectAura', 'MoodScope', 'Valence-Arousal Model'],
      model: record.model,
      usedFallback,
    },
  })
}
