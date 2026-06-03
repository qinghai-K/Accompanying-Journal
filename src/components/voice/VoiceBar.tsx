'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useVoiceStore } from '@/stores/voiceStore'
import { getVoiceOrchestrator, disposeVoiceOrchestrator } from '@/services/voiceOrchestrator'
import MicButton from './MicButton'
import Transcript from './Transcript'
import { clsx } from 'clsx'

/**
 * VoiceBar: main conversation bar component.
 *
 * Layout:
 *   [Transcript]
 *   [input field ---------------- [MicButton]]
 */
export default function VoiceBar() {
  const [inputText, setInputText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const orchRef  = useRef<ReturnType<typeof getVoiceOrchestrator> | null>(null)

  const isRecording  = useVoiceStore((s) => s.isRecording)
  const voiceState   = useVoiceStore((s) => s.voiceState)
  const isBusy       = voiceState === 'thinking' || voiceState === 'speaking'

  // Section
  useEffect(() => {
    orchRef.current = getVoiceOrchestrator()
    return () => {
      disposeVoiceOrchestrator()
      orchRef.current = null
    }
  }, [])

  const handleSend = useCallback(async () => {
    const text = inputText.trim()
    if (!text || isBusy) return
    setInputText('')
    await orchRef.current?.sendText(text)
  }, [inputText, isBusy])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend])

  const handleMicToggle = useCallback(async () => {
    if (isRecording) {
      orchRef.current?.stopListening()
    } else {
      await orchRef.current?.startListening()
    }
  }, [isRecording])

  return (
    <div className="flex flex-col gap-2 w-full max-w-xl mx-auto">

      {/* Section */}
      <Transcript />

      {/* Section */}
      <div className={clsx(
        'flex items-center gap-2 px-3 h-[42px] rounded-2xl',
        'border bg-black/60 backdrop-blur-md',
        'transition-all duration-300',
        voiceState === 'listening'
          ? 'border-emerald-400/30 shadow-[0_0_16px_rgba(52,211,153,0.08)]'
          : voiceState === 'speaking'
            ? 'border-violet-400/30 shadow-[0_0_16px_rgba(167,139,250,0.08)]'
            : 'border-white/10 shadow-[0_0_8px_rgba(255,255,255,0.03)]'
      )}>
        <input
          ref={inputRef}
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="type here..."
          disabled={isBusy || isRecording}
          className={clsx(
            'flex-1 bg-transparent outline-none',
            'text-sm text-white/80 placeholder:text-white/20',
            'disabled:cursor-not-allowed disabled:opacity-40',
            'caret-blue-300'
          )}
        />

        {/* Section */}
        {inputText.trim() && !isBusy && (
          <button
            onClick={handleSend}
            className="text-white/30 hover:text-blue-300 transition-colors duration-150 px-1"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
              strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
              <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z"/>
            </svg>
          </button>
        )}

        <MicButton onToggle={handleMicToggle} disabled={isBusy} />
      </div>
    </div>
  )
}
