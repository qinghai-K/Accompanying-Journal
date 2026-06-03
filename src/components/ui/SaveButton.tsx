'use client'

import { useCallback, useState } from 'react'
import { useSessionStore } from '@/stores/sessionStore'
import { clsx } from 'clsx'

type SaveState = 'idle' | 'saving' | 'saved' | 'empty'

export default function SaveButton() {
  const [state, setState] = useState<SaveState>('idle')
  const [pinnedAt, setPinnedAt] = useState<string | null>(null)

  const handleSave = useCallback(() => {
    if (state === 'saving' || state === 'saved') return

    const store = useSessionStore.getState()
    const hasImage = !!store.currentImageBase64
    const hasConversation = store.conversationHistory.length > store.sessionConversationStart
    if (!hasImage && !hasConversation) {
      setState('empty')
      setTimeout(() => setState('idle'), 1800)
      return
    }

    setState('saving')
    const note = store.saveMemorySession()

    if (note) {
      setPinnedAt(note.createdAt)
      store.markSessionSaved()
      setState('saved')
      setTimeout(() => setPinnedAt(null), 3600)
      setTimeout(() => setState('idle'), 3600)
    } else {
      setState('empty')
      setTimeout(() => setState('idle'), 1800)
    }
  }, [state])

  const label =
    state === 'saving' ? 'Saving...' :
    state === 'saved' ? 'Saved' :
    state === 'empty' ? 'Nothing to save' :
    'Save'

  return (
    <>
      <button
        onClick={handleSave}
        disabled={state === 'saving' || state === 'saved'}
        className={clsx(
          'button button-sm h-[42px]',
          'text-[13px] tracking-wide select-none whitespace-nowrap',
          'disabled:cursor-not-allowed',
          state === 'saved'
            ? '!border-emerald-400/50 !text-emerald-300/85'
            : state === 'empty'
              ? '!border-amber-400/50 !text-amber-300/85'
              : '',
        )}
      >
        {state === 'saved' ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
            strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
            strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
            <polyline points="17 21 17 13 7 13 7 21" />
            <polyline points="7 3 7 8 15 8" />
          </svg>
        )}
        {label}
      </button>

      {pinnedAt && (
        <div className="fixed inset-0 z-[80] pointer-events-none flex items-center justify-center">
          <div className="absolute inset-0 bg-black/20 animate-[pinFade_3600ms_ease_both]" />
          <div className="relative flex flex-col items-center gap-5">
            <div className="relative h-36 w-36">
              <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-300 shadow-[0_0_40px_rgba(110,255,190,0.9)] animate-[pinDot_1600ms_cubic-bezier(.2,.8,.2,1)_both]" />
              <div className="absolute inset-0 rounded-full border border-emerald-200/15 animate-[pinRing_1800ms_ease-out_both]" />
              <div className="absolute inset-5 rounded-full border border-sky-200/10 animate-[pinRing_2200ms_ease-out_180ms_both]" />
              <div className="absolute left-1/2 top-1/2 h-24 w-px origin-top bg-gradient-to-b from-emerald-200/0 via-emerald-200/50 to-emerald-200/0 animate-[pinNeedle_1800ms_cubic-bezier(.2,.8,.2,1)_both]" />
            </div>
            <div className="rounded-full border border-emerald-200/25 bg-black/75 px-5 py-2 text-center backdrop-blur-xl animate-[pinLabel_2600ms_ease_both]">
              <div className="text-[9px] font-mono tracking-[0.18em] text-emerald-200/55">Pinned at</div>
              <div className="mt-1 text-sm font-light tracking-[0.18em] text-white/80">
                {new Date(pinnedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
              </div>
            </div>
          </div>
          <style dangerouslySetInnerHTML={{ __html: `
            @keyframes pinFade { 0% { opacity: 0 } 18%, 82% { opacity: 1 } 100% { opacity: 0 } }
            @keyframes pinDot { 0% { transform: translate(-50%, 80px) scale(.4); opacity: 0 } 55% { transform: translate(-50%, -50%) scale(1.4); opacity: 1 } 100% { transform: translate(-50%, -50%) scale(1); opacity: .95 } }
            @keyframes pinRing { 0% { transform: scale(.2); opacity: 0 } 38% { opacity: .8 } 100% { transform: scale(1.55); opacity: 0 } }
            @keyframes pinNeedle { 0% { transform: rotate(-40deg) scaleY(0); opacity: 0 } 55% { transform: rotate(0) scaleY(1); opacity: .9 } 100% { transform: rotate(0) scaleY(.35); opacity: 0 } }
            @keyframes pinLabel { 0%, 18% { transform: translateY(12px); opacity: 0 } 35%, 78% { transform: translateY(0); opacity: 1 } 100% { transform: translateY(-8px); opacity: 0 } }
          `}} />
        </div>
      )}
    </>
  )
}
