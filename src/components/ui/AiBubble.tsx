'use client'

import { useEffect, useRef, useState } from 'react'
import { useBubbleStore } from '@/stores/bubbleStore'
import { useVoiceStore } from '@/stores/voiceStore'
import { calcRevealInterval, prepareSyncedSpeech, speakText, stopSpeech, type PreparedSpeech } from '@/services/tts'

const DEV = process.env.NODE_ENV === 'development'
const SENTENCE_END_CHARS = new Set(['.', '!', '?', '。', '！', '？'])

interface SpeechQueueItem {
  text: string
  startIndex: number
  endIndex: number
  speech: Promise<PreparedSpeech>
  generation: number
}

function ThinkingDots() {
  return (
    <span className="inline-flex h-4 items-end gap-[3px]">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className="h-[3px] w-[3px] animate-bounce rounded-full bg-violet-300/60"
          style={{ animationDelay: `${i * 80}ms`, animationDuration: '900ms' }}
        />
      ))}
    </span>
  )
}

function ListeningCard({ interimText, error }: { interimText: string; error: string | null }) {
  return (
    <div className="relative flex w-80 flex-col gap-3 rounded-2xl border border-emerald-400/15 bg-emerald-950/40 px-5 py-4 shadow-[0_0_60px_rgba(0,0,0,0.5)] backdrop-blur-xl">
      <div className="flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400/70" />
        <span className="font-mono text-[10px] tracking-widest text-white/30">LISTENING</span>
      </div>
      <div className="min-h-[1.5rem] text-sm leading-relaxed">
        {error ? (
          <span className="text-red-300/80">{error}</span>
        ) : interimText ? (
          <span className="text-emerald-100/80">
            {interimText}
            <span className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse bg-emerald-300/70 align-middle" />
          </span>
        ) : (
          <span className="text-white/25 italic">Say something...</span>
        )}
      </div>
    </div>
  )
}

export default function AiBubble() {
  const {
    visible,
    text,
    revealedText,
    translated,
    isTranslating,
    isSpeaking,
    isStreaming,
    isThinking,
    role,
    replyLang,
    hide,
    setTranslated,
    setIsTranslating,
    setIsSpeaking,
    setRevealedText,
  } = useBubbleStore()

  const voiceState = useVoiceStore((s) => s.voiceState)
  const transcriptInterim = useVoiceStore((s) => s.transcriptInterim)
  const voiceError = useVoiceStore((s) => s.error)
  const isListening = voiceState === 'listening'

  const [showOriginal, setShowOriginal] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const revealTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const speechQueueRef = useRef<SpeechQueueItem[]>([])
  const isQueuePlayingRef = useRef(false)
  const scanIndexRef = useRef(0)
  const previousTextLengthRef = useRef(0)
  const textRef = useRef('')
  const isStreamingRef = useRef(false)
  const replyLangRef = useRef(replyLang)
  const speechGenerationRef = useRef(0)

  const stopReveal = () => {
    if (revealTimer.current) {
      clearInterval(revealTimer.current)
      revealTimer.current = null
    }
  }

  const startReveal = (fullText: string, duration: number) => {
    stopReveal()
    const intervalMs = calcRevealInterval(fullText, duration)
    let index = 0
    revealTimer.current = setInterval(() => {
      index += 1
      setRevealedText(fullText.slice(0, index))
      if (index >= fullText.length) stopReveal()
    }, intervalMs)
  }

  const startSegmentReveal = (item: SpeechQueueItem, duration: number) => {
    stopReveal()
    const segment = textRef.current.slice(item.startIndex, item.endIndex)
    const intervalMs = calcRevealInterval(segment, duration)
    let index = item.startIndex
    setRevealedText(textRef.current.slice(0, index))
    revealTimer.current = setInterval(() => {
      index += 1
      setRevealedText(textRef.current.slice(0, Math.min(index, item.endIndex)))
      if (index >= item.endIndex) stopReveal()
    }, intervalMs)
  }

  const discardSpeechQueue = () => {
    speechGenerationRef.current += 1
    const pending = speechQueueRef.current
    speechQueueRef.current = []
    for (const item of pending) {
      item.speech.then((speech) => speech.dispose()).catch(() => {})
    }
  }

  const resetSpeechQueue = () => {
    discardSpeechQueue()
    isQueuePlayingRef.current = false
    scanIndexRef.current = 0
    previousTextLengthRef.current = 0
    stopReveal()
    stopSpeech()
    setRevealedText('')
    setIsSpeaking(false)
  }

  const createSpeechQueueItem = (sentence: string, startIndex: number, endIndex: number): SpeechQueueItem => {
    const generation = speechGenerationRef.current
    const speech = prepareSyncedSpeech(sentence, replyLangRef.current).then((prepared) => {
      if (generation !== speechGenerationRef.current) prepared.dispose()
      return prepared
    })

    return { text: sentence, startIndex, endIndex, speech, generation }
  }

  const playQueuedSpeech = async () => {
    if (isQueuePlayingRef.current) return
    const item = speechQueueRef.current.shift()
    if (!item) {
      if (!isStreamingRef.current) setIsSpeaking(false)
      return
    }

    isQueuePlayingRef.current = true
    setIsSpeaking(true)

    const prepared = await item.speech
    if (item.generation !== speechGenerationRef.current) {
      isQueuePlayingRef.current = false
      prepared.dispose()
      playQueuedSpeech()
      return
    }

    await prepared.play({
      onAudioReady: (duration) => {
        if (DEV) console.log(`[bubble] sentence audio ready, duration=${duration.toFixed(2)}s`)
        startSegmentReveal(item, duration)
      },
      onStart: () => setIsSpeaking(true),
      onEnd: () => {
        stopReveal()
        setRevealedText(textRef.current.slice(0, item.endIndex))
        isQueuePlayingRef.current = false
        playQueuedSpeech()
      },
    })
  }

  const enqueueReadySentences = (nextText: string, flushRemainder: boolean) => {
    let start = scanIndexRef.current
    if (start > nextText.length) start = 0

    for (let i = start; i < nextText.length; i += 1) {
      if (!SENTENCE_END_CHARS.has(nextText[i])) continue

      let end = i + 1
      while (end < nextText.length && /\s/.test(nextText[end])) end += 1

      const sentence = nextText.slice(start, end).trim()
      if (sentence) speechQueueRef.current.push(createSpeechQueueItem(sentence, start, end))
      start = end
      i = end - 1
    }

    if (flushRemainder && start < nextText.length) {
      const sentence = nextText.slice(start).trim()
      if (sentence) speechQueueRef.current.push(createSpeechQueueItem(sentence, start, nextText.length))
      start = nextText.length
    }

    scanIndexRef.current = start
    playQueuedSpeech()
  }

  const handleHide = () => {
    hide()
    discardSpeechQueue()
    isQueuePlayingRef.current = false
    stopReveal()
    stopSpeech()
  }

  const handleReplay = () => {
    stopSpeech()
    stopReveal()
    setRevealedText('')
    setIsSpeaking(true)
    speakText(text, () => setIsSpeaking(true), () => setIsSpeaking(false), replyLang)
  }

  const handleTranslate = async () => {
    if (translated) {
      setShowOriginal((value) => !value)
      return
    }

    setIsTranslating(true)
    abortRef.current?.abort()
    abortRef.current = new AbortController()

    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Translate the following text into natural English. Only output the translation:\n\n${text}`,
        }),
        signal: abortRef.current.signal,
      })
      if (!res.ok) throw new Error('translate failed')

      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let result = ''
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const data = line.slice(6).trim()
          if (data === '[DONE]') continue
          try {
            const delta = JSON.parse(data).choices?.[0]?.delta?.content ?? ''
            result += delta
          } catch {}
        }
      }
      setTranslated(result.trim())
      setShowOriginal(false)
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) {
        setIsTranslating(false)
      }
    }
  }

  useEffect(() => {
    textRef.current = text
    isStreamingRef.current = isStreaming
    replyLangRef.current = replyLang
  }, [isStreaming, replyLang, text])

  useEffect(() => {
    if (role !== 'assistant') resetSpeechQueue()
  }, [role])

  useEffect(() => {
    if (!visible || role !== 'assistant') return

    if (isStreaming && text.length < previousTextLengthRef.current) {
      resetSpeechQueue()
    }

    if (isStreaming && text === '' && previousTextLengthRef.current !== 0) {
      resetSpeechQueue()
    }

    const flushRemainder = !isStreaming
    enqueueReadySentences(text, flushRemainder)
    previousTextLengthRef.current = text.length
  }, [isStreaming, role, text, visible])

  useEffect(() => {
    if (!visible) {
      discardSpeechQueue()
      isQueuePlayingRef.current = false
      stopSpeech()
      stopReveal()
    }
  }, [visible])

  useEffect(() => () => {
    abortRef.current?.abort()
    discardSpeechQueue()
    stopReveal()
  }, [])

  if (!visible && !isListening) return null

  if (isListening) {
    return (
      <div className="pointer-events-auto">
        <ListeningCard interimText={transcriptInterim} error={voiceError} />
      </div>
    )
  }

  const isUser = role === 'user'
  const displayText = translated && !showOriginal ? translated : isSpeaking ? revealedText : revealedText || text
  const statusLabel = isUser ? 'YOU' : isSpeaking ? 'SPEAKING' : (isStreaming || isThinking) ? 'THINKING' : 'STARDUST'

  return (
    <div className="pointer-events-auto">
      <div className={[
        'relative flex w-80 flex-col gap-3 rounded-2xl border px-5 py-4 shadow-[0_0_60px_rgba(0,0,0,0.5)] backdrop-blur-xl',
        isUser ? 'border-blue-400/15 bg-blue-950/60' : 'border-white/10 bg-black/75',
      ].join(' ')}>
        <button
          onClick={handleHide}
          className="absolute right-3 top-3 text-white/20 transition-colors hover:text-white/50"
          aria-label="Close"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="h-3.5 w-3.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="flex items-center gap-1.5">
          <span className={['h-1.5 w-1.5 rounded-full', isUser ? 'bg-blue-400/60' : 'bg-violet-400/70'].join(' ')} />
          <span className="font-mono text-[10px] tracking-widest text-white/30">{statusLabel}</span>
        </div>

        <div className="min-h-[1.5rem] text-sm leading-relaxed">
          {isThinking && !displayText ? (
            <ThinkingDots />
          ) : (
            <span className={isUser ? 'text-blue-100/80' : 'text-white/85'}>
              {displayText}
              {!isUser && (isStreaming || isSpeaking) && (
                <span className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse bg-violet-300/70 align-middle" />
              )}
            </span>
          )}
        </div>

        {!isUser && translated && (
          <button onClick={() => setShowOriginal((value) => !value)} className="text-left text-[10px] text-white/25 transition-colors hover:text-white/50">
            {showOriginal ? 'show translation' : 'show original'}
          </button>
        )}

        {!isUser && (
          <div className="flex items-center gap-3 pt-0.5">
            <button
              onClick={handleReplay}
              disabled={isSpeaking || isStreaming || isThinking}
              className="text-[11px] text-white/35 transition-colors hover:text-white/65 disabled:opacity-30"
            >
              replay
            </button>
            <button
              onClick={handleTranslate}
              disabled={isTranslating || isStreaming || isThinking}
              className="text-[11px] text-white/35 transition-colors hover:text-white/65 disabled:opacity-30"
            >
              {translated && !showOriginal ? 'original' : isTranslating ? 'translating...' : 'translate'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
