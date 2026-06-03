'use client'

import { useState } from 'react'
import { useDiaryStore } from '@/stores/diaryStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useLangStore } from '@/stores/langStore'

const DEV = process.env.NODE_ENV === 'development'

export default function DiaryCard() {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [regenerating, setRegenerating] = useState(false)

  const insight       = useDiaryStore((s) => s.insight)
  const noteStatus    = useSessionStore((s) => s.currentNoteStatus)
  const diaryText     = useSessionStore((s) => s.currentDiary)
  const lang          = useLangStore((s) => s.lang)

  const isGenerating  = noteStatus === 'generating' || regenerating
  const isReady       = noteStatus === 'ready' && !!diaryText
  const hasContent    = insight !== null || isGenerating || isReady

  if (!hasContent) return null

  async function handleCopy() {
    if (!diaryText) return
    try {
      await navigator.clipboard.writeText(diaryText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      if (DEV) console.warn('[DiaryCard] clipboard write failed')
    }
  }

  async function handleRegenerate() {
    if (!insight || regenerating) return
    setRegenerating(true)
    useSessionStore.getState().setNoteStatus('generating')
    useSessionStore.getState().setCurrentDiary('')

    try {
      const history = useSessionStore.getState().conversationHistory.slice(-10)
      const res = await fetch('/api/diary', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ insight, lang, conversationHistory: history }),
      })
      if (!res.ok) throw new Error(`diary API ${res.status}`)

      const reader  = res.body!.getReader()
      const decoder = new TextDecoder()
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
          if (data === '[DONE]') break
          try {
            const delta = JSON.parse(data).choices?.[0]?.delta?.content ?? ''
            if (delta) useSessionStore.getState().appendDiary(delta)
          } catch { /* skip */ }
        }
      }

      const newDiary = useSessionStore.getState().currentDiary
      useSessionStore.getState().setNoteStatus('ready')
      useSessionStore.getState().addNote({
        id: `diary-${Date.now()}`,
        type: 'diary',
        title: insight.inferredEmotion || 'Diary',
        content: newDiary,
        createdAt: new Date().toISOString(),
        source: 'regenerate',
      })
    } catch (e) {
      if (DEV) console.warn('[DiaryCard] regenerate failed:', e)
      useSessionStore.getState().setNoteStatus('error')
    } finally {
      setRegenerating(false)
    }
  }

  return (
    <div className="relative">
      {/* ── Trigger button ── */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3.5 py-1.5
          rounded-full
          border border-white/[0.12]
          bg-white/[0.04] backdrop-blur-xl
          shadow-[0_0_16px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.06)]
          text-[10px] font-mono tracking-[0.2em] text-white/35
          hover:text-white/60 hover:border-white/25 hover:bg-white/[0.07]
          transition-all duration-200 select-none"
      >
        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 transition-colors ${
          isGenerating ? 'bg-rose-400/80 animate-pulse'
          : isReady    ? 'bg-rose-400/50'
          :              'bg-white/15'
        }`} />

        MEMORY NOTE

        {isReady && !isGenerating && (
          <span className="text-[9px] text-rose-300/40 tracking-widest">READY</span>
        )}
        {isGenerating && (
          <span className="w-2.5 h-2.5 rounded-full border border-rose-300/40 border-t-transparent animate-spin" />
        )}
      </button>

      {/* ── Expanded panel ── */}
      {open && (
        <div className="absolute top-full right-0 mt-2 w-72 z-50
          animate-in fade-in zoom-in-95 duration-200
          rounded-2xl border border-white/10
          bg-black/80 backdrop-blur-xl
          shadow-[0_8px_40px_rgba(0,0,0,0.6)]
          px-5 py-4 flex flex-col gap-3">

          {/* Header row */}
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-mono tracking-[0.2em] text-white/20 uppercase">
              Memory Note
            </span>
            <button
              onClick={() => setOpen(false)}
              className="text-white/20 hover:text-white/50 transition-colors text-xs leading-none"
            >
              ✕
            </button>
          </div>

          {/* Emotion tags */}
          {insight && (insight.moodTags.length > 0 || insight.inferredEmotion) && (
            <div className="flex flex-wrap gap-1.5">
              {insight.inferredEmotion && (
                <span className="text-[10px] text-rose-300/50 border border-rose-300/20
                  rounded-full px-2 py-0.5">
                  {insight.inferredEmotion}
                </span>
              )}
              {insight.moodTags.map((tag) => (
                <span key={tag} className="text-[10px] text-white/25 border border-white/10
                  rounded-full px-2 py-0.5">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Diary body */}
          <div className="text-sm text-white/75 leading-relaxed min-h-[4rem]">
            {diaryText ? (
              <>
                {diaryText}
                {isGenerating && (
                  <span className="inline-block w-0.5 h-3.5 bg-rose-300/60 ml-0.5 align-middle animate-pulse" />
                )}
              </>
            ) : isGenerating ? (
              <span className="text-white/30 text-xs">
                {lang === 'en' ? 'Writing...' : 'Writing...'}
              </span>
            ) : (
              <span className="text-white/20 text-xs">
                {lang === 'en' ? 'No note yet' : 'No note yet'}
              </span>
            )}
          </div>

          {/* Memory tone */}
          {insight?.memoryTone && !isGenerating && (
            <p className="text-[10px] text-white/20 border-t border-white/5 pt-2">
              {insight.memoryTone}
            </p>
          )}

          {/* Action buttons */}
          <div className="flex gap-2 pt-1 border-t border-white/5">
            <button
              onClick={handleCopy}
              disabled={!diaryText}
              className="flex-1 py-1.5 rounded-lg text-[10px] font-mono tracking-widest
                border border-white/10 text-white/30
                hover:text-white/60 hover:border-white/20
                disabled:opacity-30 disabled:cursor-not-allowed
                transition-all duration-150"
            >
              {copied ? (lang === 'en' ? 'COPIED' : 'COPIED') : 'COPY'}
            </button>
            <button
              onClick={handleRegenerate}
              disabled={!insight || isGenerating}
              className="flex-1 py-1.5 rounded-lg text-[10px] font-mono tracking-widest
                border border-white/10 text-white/30
                hover:text-white/60 hover:border-white/20
                disabled:opacity-30 disabled:cursor-not-allowed
                transition-all duration-150"
            >
              {isGenerating ? (lang === 'en' ? 'WRITING...' : 'WRITING...') : 'REGEN'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
