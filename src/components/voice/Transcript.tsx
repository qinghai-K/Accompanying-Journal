'use client'

import { useVoiceStore } from '@/stores/voiceStore'
import { clsx } from 'clsx'

const STATE_COLORS: Record<string, string> = {
  idle:      'text-white/20',
  listening: 'text-emerald-400/70',
  thinking:  'text-blue-400/70',
  speaking:  'text-violet-400/70',
}

const STATE_LABELS: Record<string, string> = {
  idle:      'IDLE',
  listening: 'LISTENING',
  thinking:  'THINKING',
  speaking:  'SPEAKING',
}

export default function Transcript() {
  const voiceState      = useVoiceStore((s) => s.voiceState)
  const gatewayConnected = useVoiceStore((s) => s.gatewayConnected)
  const audioLevel      = useVoiceStore((s) => s.audioLevel)
  const error           = useVoiceStore((s) => s.error)
  const transcriptInterim = useVoiceStore((s) => s.transcriptInterim)

  return (
    <div className="flex items-center gap-3 w-full max-w-xl mx-auto px-1 min-h-[1.25rem]">

      {/* Section */}
      <span className={clsx(
        'text-[10px] font-mono tracking-widest transition-colors duration-300',
        STATE_COLORS[voiceState] ?? 'text-white/20',
      )}>
        {STATE_LABELS[voiceState] ?? voiceState.toUpperCase()}
      </span>

      {/* Section */}
      {voiceState === 'listening' && (
        <div className="flex items-end gap-0.5 h-3">
          {[0.3, 0.6, 0.4, 0.8, 0.5, 0.7, 0.35].map((base, i) => (
            <div
              key={i}
              className="w-0.5 bg-emerald-400/60 rounded-full transition-all duration-75"
              style={{ height: `${Math.max(2, (base * 0.3 + audioLevel * 0.7) * 12)}px` }}
            />
          ))}
        </div>
      )}

      {/* Section */}
      {transcriptInterim && (
        <span className="text-[11px] text-white/25 italic truncate max-w-[16rem]">
          {transcriptInterim}
        </span>
      )}

      {/* Section */}
      {error && (
        <span className="text-[11px] text-red-400/70 truncate max-w-[20rem]">{error}</span>
      )}

      {/* Section */}
      <div className="ml-auto flex items-center gap-1.5 flex-shrink-0">
        <span className={clsx('w-1.5 h-1.5 rounded-full',
          gatewayConnected ? 'bg-emerald-400/60' : 'bg-white/15')} />
        <span className="text-[9px] text-white/20 font-mono">
          {gatewayConnected ? 'GW' : 'offline'}
        </span>
      </div>

    </div>
  )
}
