'use client'

import { useVoiceStore } from '@/stores/voiceStore'
import { clsx } from 'clsx'

// Section
const MicIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
    strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z"/>
    <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
    <line x1="12" y1="19" x2="12" y2="22"/>
  </svg>
)

// Section
const StopIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
    <rect x="6" y="6" width="12" height="12" rx="2"/>
  </svg>
)

interface MicButtonProps {
  onToggle: () => void
  disabled?: boolean
}

export default function MicButton({ onToggle, disabled }: MicButtonProps) {
  const isRecording      = useVoiceStore((s) => s.isRecording)
  const audioLevel       = useVoiceStore((s) => s.audioLevel)

  // Section
  const pulseScale = isRecording ? 1 + audioLevel * 0.6 : 1

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      title={isRecording ? 'Stop Recording' : 'Start Voice Input'}
      className={clsx(
        'relative flex items-center justify-center',
        'w-10 h-10 rounded-full shrink-0',
        'border transition-all duration-200 select-none outline-none',
        'focus-visible:ring-2 focus-visible:ring-blue-400/50',
        isRecording
          ? 'border-red-400/80 bg-red-500/20 text-red-300 hover:bg-red-500/30'
          : 'border-white/20 bg-white/5 text-white/50 hover:border-blue-400/50 hover:text-blue-300 hover:bg-blue-500/10'
      )}
    >
      {/* Section */}
      {isRecording && (
        <span
          className="absolute inset-0 rounded-full border border-red-400/40 animate-ping"
          style={{ transform: `scale(${pulseScale})` }}
        />
      )}
      {isRecording ? <StopIcon /> : <MicIcon />}
    </button>
  )
}
