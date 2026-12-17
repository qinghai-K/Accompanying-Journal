export type MoodSource = 'chat' | 'garden' | 'photo' | 'diary' | 'music' | 'manual'

export type EmotionName =
  | 'anger'
  | 'contempt'
  | 'disgust'
  | 'fear'
  | 'frustration'
  | 'gratitude'
  | 'joy'
  | 'love'
  | 'neutral'
  | 'sadness'
  | 'surprise'

export type EmotionProbability = {
  label: EmotionName
  score: number
}

export type MoodRecord = {
  id: string
  text: string
  source: MoodSource
  timestamp: string
  model: string
  usedFallback: boolean
  emotions: EmotionProbability[]
  primaryEmotion: EmotionName
  confidence: number
  valence: number
  arousal: number
  rawMoodScore: number
  moodScore: number
  trend: 'rising' | 'falling' | 'stable' | 'volatile'
  cause: string
  suggestion: string
}

const EMOTION_SPACE: Record<EmotionName, { valence: number; arousal: number }> = {
  anger: { valence: -0.72, arousal: 0.82 },
  contempt: { valence: -0.58, arousal: 0.46 },
  disgust: { valence: -0.68, arousal: 0.55 },
  fear: { valence: -0.78, arousal: 0.86 },
  frustration: { valence: -0.62, arousal: 0.7 },
  gratitude: { valence: 0.78, arousal: 0.42 },
  joy: { valence: 0.84, arousal: 0.68 },
  love: { valence: 0.88, arousal: 0.5 },
  neutral: { valence: 0.02, arousal: 0.18 },
  sadness: { valence: -0.74, arousal: 0.34 },
  surprise: { valence: 0.18, arousal: 0.78 },
}

const SOURCE_WEIGHT: Record<MoodSource, number> = {
  chat: 1,
  garden: 1.08,
  photo: 0.9,
  diary: 1.15,
  music: 0.72,
  manual: 0.85,
}

const KEYWORD_HINTS: Array<{ emotion: EmotionName; terms: string[] }> = [
  { emotion: 'sadness', terms: ['sad', 'lonely', 'miss', 'missing', 'cry', 'lost', 'alone', '难过', '孤独', '想念', '失落', '哭'] },
  { emotion: 'joy', terms: ['happy', 'glad', 'smile', 'excited', 'fun', '开心', '快乐', '高兴', '兴奋'] },
  { emotion: 'love', terms: ['love', 'warm', 'together', 'hug', 'care', '喜欢', '爱', '温暖', '陪伴', '拥抱'] },
  { emotion: 'gratitude', terms: ['thank', 'grateful', 'appreciate', '谢谢', '感谢', '感激'] },
  { emotion: 'fear', terms: ['afraid', 'scared', 'worry', 'anxious', 'nervous', '害怕', '担心', '焦虑', '紧张'] },
  { emotion: 'anger', terms: ['angry', 'mad', 'furious', 'annoyed', '生气', '愤怒', '烦'] },
  { emotion: 'frustration', terms: ['tired', 'stuck', 'pressure', 'stress', 'failed', '累', '压力', '崩溃', '失败', '烦躁'] },
  { emotion: 'surprise', terms: ['surprised', 'unexpected', 'suddenly', 'wow', '惊讶', '突然', '没想到'] },
]

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function hasEmotionTerm(text: string, term: string) {
  if (/^[a-z]+$/i.test(term)) {
    return new RegExp(`(^|[^a-z])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(text)
  }
  return text.includes(term)
}

function normalizeProbabilities(emotions: EmotionProbability[]) {
  const known = emotions
    .filter((item): item is EmotionProbability => Boolean(item.label in EMOTION_SPACE))
    .map((item) => ({ label: item.label, score: clamp(Number(item.score) || 0, 0, 1) }))

  const total = known.reduce((sum, item) => sum + item.score, 0)
  if (!known.length || total <= 0) return [{ label: 'neutral' as const, score: 1 }]

  return known
    .map((item) => ({ ...item, score: item.score / total }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
}

export function localEmotionFallback(text: string): EmotionProbability[] {
  const lower = text.toLowerCase()
  let matchedTerms = 0
  const scores: Record<EmotionName, number> = {
    anger: 0.02,
    contempt: 0.01,
    disgust: 0.01,
    fear: 0.02,
    frustration: 0.03,
    gratitude: 0.03,
    joy: 0.05,
    love: 0.05,
    neutral: 0.5,
    sadness: 0.05,
    surprise: 0.02,
  }

  for (const hint of KEYWORD_HINTS) {
    for (const term of hint.terms) {
      if (hasEmotionTerm(lower, term)) {
        matchedTerms += 1
        scores[hint.emotion] += term.length > 2 ? 0.32 : 0.22
        scores.neutral -= 0.12
      }
    }
  }

  if (matchedTerms > 0) {
    scores.neutral *= 0.48
  }

  return normalizeProbabilities(
    Object.entries(scores).map(([label, score]) => ({
      label: label as EmotionName,
      score: clamp(score, 0.01, 1),
    })),
  )
}

export function createMoodRecord(params: {
  text: string
  source: MoodSource
  emotions: EmotionProbability[]
  previousScores?: number[]
  usedFallback: boolean
  model: string
}): MoodRecord {
  const emotions = normalizeProbabilities(params.emotions)
  const primary = emotions[0]
  const confidence = primary.score
  const weightedSpace = emotions.reduce(
    (acc, emotion) => {
      const space = EMOTION_SPACE[emotion.label]
      acc.valence += emotion.score * space.valence
      acc.arousal += emotion.score * space.arousal
      return acc
    },
    { valence: 0, arousal: 0 },
  )

  const negativeArousal = weightedSpace.valence < 0 ? weightedSpace.arousal : 0
  const sourceWeight = SOURCE_WEIGHT[params.source]
  const rawMoodScore = clamp(50 + 36 * weightedSpace.valence * sourceWeight - 8 * negativeArousal, 0, 100)
  const previous = params.previousScores?.at(-1)
  const alpha = clamp(0.34 + confidence * 0.26, 0.34, 0.6)
  const moodScore = previous === undefined ? rawMoodScore : alpha * rawMoodScore + (1 - alpha) * previous
  const recent = [...(params.previousScores ?? []), moodScore].slice(-4)
  const delta = recent.length > 1 ? recent[recent.length - 1] - recent[0] : 0
  const volatility =
    recent.length > 2
      ? recent.slice(1).reduce((sum, value, index) => sum + Math.abs(value - recent[index]), 0) / (recent.length - 1)
      : 0

  const trend =
    volatility > 18 ? 'volatile' : delta > 7 ? 'rising' : delta < -7 ? 'falling' : 'stable'

  return {
    id: `mood_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    text: params.text,
    source: params.source,
    timestamp: new Date().toISOString(),
    model: params.model,
    usedFallback: params.usedFallback,
    emotions,
    primaryEmotion: primary.label,
    confidence,
    valence: Number(weightedSpace.valence.toFixed(3)),
    arousal: Number(weightedSpace.arousal.toFixed(3)),
    rawMoodScore: Math.round(rawMoodScore),
    moodScore: Math.round(moodScore),
    trend,
    cause: buildCause(primary.label, params.source, params.text),
    suggestion: buildSuggestion(primary.label, trend),
  }
}

function buildCause(emotion: EmotionName, source: MoodSource, text: string) {
  const sourceText = {
    chat: 'recent conversation',
    garden: 'Companion Garden dialogue',
    photo: 'uploaded memory',
    diary: 'diary note',
    music: 'music interaction',
    manual: 'manual mood note',
  }[source]
  const shortText = text.replace(/\s+/g, ' ').trim().slice(0, 88)

  if (emotion === 'sadness') return `The ${sourceText} contains loss, distance, or missing: "${shortText}".`
  if (emotion === 'frustration') return `The ${sourceText} suggests pressure or blocked effort: "${shortText}".`
  if (emotion === 'fear') return `The ${sourceText} points to uncertainty or worry: "${shortText}".`
  if (emotion === 'joy') return `The ${sourceText} carries positive energy and recovery: "${shortText}".`
  if (emotion === 'love') return `The ${sourceText} shows attachment, care, or a wish to stay connected.`
  if (emotion === 'gratitude') return `The ${sourceText} includes appreciation and emotional support.`
  return `The ${sourceText} is emotionally mild, with no strong negative signal.`
}

function buildSuggestion(emotion: EmotionName, trend: MoodRecord['trend']) {
  if (trend === 'falling') return 'Open the Companion Garden and turn this feeling into a short dialogue before it accumulates.'
  if (trend === 'volatile') return 'Choose one calming Moonbeat track and add a short diary note to stabilize the emotional trace.'
  if (emotion === 'sadness') return 'Save one gentle memory in the gallery, then replay it with a slow song instead of holding it alone.'
  if (emotion === 'frustration' || emotion === 'fear') return 'Write the worry as one sentence, then ask the digital human for a small next step.'
  if (emotion === 'joy' || emotion === 'gratitude' || emotion === 'love') return 'Keep this moment as a time capsule so the positive memory can return later.'
  return 'Add one sentence about today so the system can learn a more personal emotional baseline.'
}
