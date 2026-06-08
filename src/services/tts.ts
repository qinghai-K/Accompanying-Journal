import { useLangStore, type Lang } from '@/stores/langStore'

const ENABLE_FALLBACK = false
const DEFAULT_PLAYBACK_RATE = 1
const TTS_REQUEST_TIMEOUT_MS = 30000

let currentAudio: HTMLAudioElement | null = null
let currentUtterance: SpeechSynthesisUtterance | null = null
let currentAudioDispose: (() => void) | null = null

export interface SpeakSyncedCallbacks {
  onAudioReady: (duration: number) => void
  onStart?: () => void
  onEnd?: () => void
}

export interface PreparedSpeech {
  text: string
  duration: number
  play: (callbacks: SpeakSyncedCallbacks) => Promise<void>
  dispose: () => void
}

function normalizeSpeechText(text: string) {
  return text
    .replace(/([.!?;:,。！？；：，])\s*/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim()
}

function estimateSpeechDuration(text: string) {
  return Math.max(1, text.length / 6)
}

function finishWithoutAudio(onAudioReady?: (duration: number) => void, onEnd?: () => void) {
  onAudioReady?.(0)
  onEnd?.()
}

function fallbackOrEnd(
  text: string,
  lang: Lang,
  onStart?: () => void,
  onEnd?: () => void,
  onAudioReady?: (duration: number) => void,
) {
  if (!ENABLE_FALLBACK) {
    finishWithoutAudio(onAudioReady, onEnd)
    return
  }

  onAudioReady?.(estimateSpeechDuration(text))
  speakFallback(text, lang, onStart, onEnd)
}

function createSilentSpeech(text: string): PreparedSpeech {
  return {
    text,
    duration: 0,
    play: async ({ onAudioReady, onEnd }) => {
      onAudioReady(0)
      onEnd?.()
    },
    dispose: () => {},
  }
}

async function fetchTtsAudio(text: string, lang: Lang, voiceSampleAudio?: string) {
  const abort = new AbortController()
  const timeout = window.setTimeout(() => abort.abort(), TTS_REQUEST_TIMEOUT_MS)

  try {
    return await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: abort.signal,
      body: JSON.stringify({
        text: normalizeSpeechText(text),
        lang,
        rate: DEFAULT_PLAYBACK_RATE,
        voiceSampleAudio,
      }),
    })
  } finally {
    window.clearTimeout(timeout)
  }
}

async function createPreparedSpeechFromBlob(text: string, blob: Blob): Promise<PreparedSpeech> {
  const url = URL.createObjectURL(blob)
  const audio = new Audio(url)
  audio.playbackRate = DEFAULT_PLAYBACK_RATE
  audio.preservesPitch = true
  let disposed = false
  let duration = 0

  await new Promise<void>((resolve) => {
    let done = false
    const fire = () => {
      if (done) return
      done = true
      duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
      resolve()
    }
    audio.onloadedmetadata = fire
    audio.oncanplay = fire
    window.setTimeout(fire, 400)
  })

  const dispose = () => {
    if (disposed) return
    disposed = true
    audio.pause()
    URL.revokeObjectURL(url)
    if (currentAudio === audio) {
      currentAudio = null
      currentAudioDispose = null
    }
  }

  return {
    text,
    duration,
    dispose,
    play: ({ onAudioReady, onStart, onEnd }) => new Promise<void>((resolve) => {
      if (disposed) {
        onAudioReady(0)
        onEnd?.()
        resolve()
        return
      }

      currentAudio = audio
      currentAudioDispose = dispose

      const finish = () => {
        dispose()
        onEnd?.()
        resolve()
      }

      audio.onplay = () => {
        onStart?.()
        onAudioReady(duration)
      }
      audio.onended = finish
      audio.onerror = (event) => {
        console.warn('[tts] audio error:', event)
        onAudioReady(0)
        finish()
      }

      void audio.play().catch((error) => {
        console.warn('[tts] audio play failed:', error)
        onAudioReady(0)
        finish()
      })
    }),
  }
}

export async function prepareSyncedSpeech(
  text: string,
  lang: Lang = useLangStore.getState().lang,
  voiceSampleAudio?: string,
): Promise<PreparedSpeech> {
  const t0 = performance.now()
  const ms = () => (performance.now() - t0).toFixed(0)

  console.log(`[tts] prepareSyncedSpeech start lang=${lang} textLen=${text.length}`)

  try {
    const res = await fetchTtsAudio(text, lang, voiceSampleAudio)
    console.log(`[tts] response status=${res.status} provider=${res.headers.get('x-tts-provider') ?? 'unknown'} t=+${ms()}ms`)

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      console.warn(`[tts] API unavailable (${res.status}): ${errText}`)
      return createSilentSpeech(text)
    }

    const blob = await res.blob()
    console.log(`[tts] blob ready size=${blob.size} t=+${ms()}ms`)

    if (blob.size === 0) {
      console.warn('[tts] empty blob')
      return createSilentSpeech(text)
    }

    return await createPreparedSpeechFromBlob(text, blob)
  } catch (error) {
    console.warn('[tts] falling back to browser speech:', error)
    return createSilentSpeech(text)
  }
}

export async function speakSynced(
  text: string,
  callbacks: SpeakSyncedCallbacks,
  lang: Lang = useLangStore.getState().lang,
  voiceSampleAudio?: string,
): Promise<void> {
  stopSpeech()
  const speech = await prepareSyncedSpeech(text, lang, voiceSampleAudio)
  try {
    await speech.play(callbacks)
  } finally {
    speech.dispose()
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
    const res = await fetchTtsAudio(text, lang, voiceSampleAudio)
    console.log(`[tts] speakText response status=${res.status} provider=${res.headers.get('x-tts-provider') ?? 'unknown'} t=+${ms()}ms`)

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      console.warn(`[tts] API unavailable (${res.status}): ${errText}`)
      fallbackOrEnd(text, lang, onStart, onEnd)
      return
    }

    const blob = await res.blob()
    if (blob.size === 0) {
      fallbackOrEnd(text, lang, onStart, onEnd)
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
      fallbackOrEnd(text, lang, onStart, onEnd)
    }

    console.log(`[tts] speakText play t=+${ms()}ms`)
    await audio.play()
  } catch (error) {
    console.warn('[tts] falling back to browser speech:', error)
    fallbackOrEnd(text, lang, onStart, onEnd)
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
  utterance.voice = pickFallbackVoice(lang)
  utterance.onstart = () => onStart?.()
  utterance.onend = () => {
    currentUtterance = null
    onEnd?.()
  }
  utterance.onerror = () => {
    currentUtterance = null
    onEnd?.()
  }

  currentUtterance = utterance
  if (window.speechSynthesis.paused) window.speechSynthesis.resume()
  window.speechSynthesis.speak(utterance)
}

function pickFallbackVoice(lang: Lang) {
  const voices = window.speechSynthesis.getVoices()
  if (voices.length === 0) return null
  const prefix = lang === 'en' ? 'en' : 'zh'
  return voices.find((voice) => voice.lang.toLowerCase().startsWith(prefix))
    ?? voices.find((voice) => voice.default)
    ?? voices[0]
}

export function stopSpeech() {
  currentAudioDispose?.()
  if (currentAudio) {
    currentAudio.pause()
    currentAudio = null
  }
  currentAudioDispose = null
  currentUtterance = null
  window.speechSynthesis?.cancel()
}

export function calcRevealInterval(text: string, duration: number): number {
  const defaultCharsPerSecond = 6
  if (!duration || !text.length) return Math.round(1000 / defaultCharsPerSecond)
  return Math.max(30, Math.round((duration * 0.9 * 1000) / text.length))
}
