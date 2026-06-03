import { useLangStore, type Lang } from '@/stores/langStore'

const ENABLE_FALLBACK = false
const DEFAULT_PLAYBACK_RATE = 1.14

let currentAudio: HTMLAudioElement | null = null

export interface SpeakSyncedCallbacks {
  onAudioReady: (duration: number) => void
  onStart?: () => void
  onEnd?: () => void
}

function normalizeSpeechText(text: string) {
  return text
    .replace(/[，,]\s*/g, '，')
    .replace(/[。！？!?]\s*/g, (mark) => `${mark.trim()} `)
    .replace(/\s+/g, ' ')
    .trim()
}

export async function speakSynced(
  text: string,
  callbacks: SpeakSyncedCallbacks,
  lang: Lang = useLangStore.getState().lang,
  voiceSampleAudio?: string,
): Promise<void> {
  stopSpeech()

  const { onAudioReady, onStart, onEnd } = callbacks
  const t0 = performance.now()
  const ms = () => (performance.now() - t0).toFixed(0)

  console.log(`[tts] speakSynced start lang=${lang} textLen=${text.length}`)

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: normalizeSpeechText(text),
        lang,
        rate: DEFAULT_PLAYBACK_RATE,
        voiceSampleAudio,
      }),
    })
    console.log(`[tts] response status=${res.status} provider=${res.headers.get('x-tts-provider') ?? 'unknown'} t=+${ms()}ms`)

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      console.error(`[tts] API failed (${res.status}): ${errText}`)
      onAudioReady(0)
      onEnd?.()
      return
    }

    const blob = await res.blob()
    console.log(`[tts] blob ready size=${blob.size} t=+${ms()}ms`)

    if (blob.size === 0) {
      console.error('[tts] empty blob')
      onAudioReady(0)
      onEnd?.()
      return
    }

    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    audio.playbackRate = DEFAULT_PLAYBACK_RATE
    audio.preservesPitch = true
    currentAudio = audio
    let audioDuration = 0

    await new Promise<void>((resolve) => {
      let done = false
      const fire = () => {
        if (done) return
        done = true
        audioDuration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
        resolve()
      }
      audio.oncanplay = fire
      window.setTimeout(fire, 400)
    })

    audio.onplay = () => {
      onStart?.()
      onAudioReady(audioDuration)
    }
    audio.onended = () => {
      URL.revokeObjectURL(url)
      currentAudio = null
      onEnd?.()
    }
    audio.onerror = (e) => {
      console.error('[tts] audio error:', e)
      URL.revokeObjectURL(url)
      currentAudio = null
      onEnd?.()
    }

    await audio.play()
  } catch (e) {
    console.error('[tts] unexpected error:', e)
    onAudioReady(0)
    onEnd?.()
  }
}

export async function speakText(
  text: string,
  onStart?: () => void,
  onEnd?: () => void,
  lang: Lang = useLangStore.getState().lang,
  voiceSampleAudio?: string,
): Promise<void> {
  stopSpeech()
  const t0 = performance.now()
  const ms = () => (performance.now() - t0).toFixed(0)
  console.log(`[tts] speakText start lang=${lang} textLen=${text.length}`)

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: normalizeSpeechText(text),
        lang,
        rate: DEFAULT_PLAYBACK_RATE,
        voiceSampleAudio,
      }),
    })
    console.log(`[tts] speakText response status=${res.status} provider=${res.headers.get('x-tts-provider') ?? 'unknown'} t=+${ms()}ms`)

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      console.error(`[tts] API failed (${res.status}): ${errText}`)
      if (ENABLE_FALLBACK) speakFallback(text, lang, onStart, onEnd)
      else onEnd?.()
      return
    }

    const blob = await res.blob()
    if (blob.size === 0) {
      onEnd?.()
      return
    }

    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    audio.playbackRate = DEFAULT_PLAYBACK_RATE
    audio.preservesPitch = true
    currentAudio = audio

    audio.onplay = () => onStart?.()
    audio.onended = () => {
      URL.revokeObjectURL(url)
      currentAudio = null
      onEnd?.()
    }
    audio.onerror = () => {
      URL.revokeObjectURL(url)
      currentAudio = null
      onEnd?.()
    }

    console.log(`[tts] speakText play t=+${ms()}ms`)
    await audio.play()
  } catch (e) {
    console.error('[tts] unexpected error:', e)
    onEnd?.()
  }
}

function speakFallback(text: string, lang: Lang, onStart?: () => void, onEnd?: () => void) {
  if (!window.speechSynthesis) {
    onEnd?.()
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang === 'en' ? 'en-US' : 'zh-CN'
  utterance.rate = DEFAULT_PLAYBACK_RATE
  utterance.onstart = () => onStart?.()
  utterance.onend = () => onEnd?.()
  utterance.onerror = () => onEnd?.()
  window.speechSynthesis.speak(utterance)
}

export function stopSpeech() {
  if (currentAudio) {
    currentAudio.pause()
    currentAudio = null
  }
  window.speechSynthesis?.cancel()
}

export function calcRevealInterval(text: string, duration: number): number {
  const defaultCharsPerSecond = 6
  if (!duration || !text.length) return Math.round(1000 / defaultCharsPerSecond)
  return Math.max(30, Math.round((duration * 0.9 * 1000) / text.length))
}
