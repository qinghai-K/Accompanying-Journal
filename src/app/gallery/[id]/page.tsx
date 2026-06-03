'use client'

import { use, useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useSessionStore } from '@/stores/sessionStore'
import { speakText, stopSpeech } from '@/services/tts'
import MemoryParticleCanvas from '@/components/gallery/MemoryParticleCanvas'

const TYPE_LABEL: Record<string, string> = {
  diary: 'DIARY',
  memory: 'MEMORY',
  'image-insight': 'INSIGHT',
}

const TYPE_COLOR: Record<string, string> = {
  diary: 'text-rose-300/60 border-rose-300/20',
  memory: 'text-sky-300/60 border-sky-300/20',
  'image-insight': 'text-amber-300/60 border-amber-300/20',
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

function SpeakerSvg({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
      strokeLinecap="round" strokeLinejoin="round"
      className={`w-3.5 h-3.5 mt-0.5 flex-shrink-0 transition-colors duration-200 ${
        active ? 'text-sky-400' : 'text-white/25 group-hover/msg:text-white/50'
      }`}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      {active && (
        <>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </>
      )}
    </svg>
  )
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <div className="flex items-center gap-3 mb-4">
        <div className="flex-1 h-px bg-white/[0.06]" />
        <span className="text-[9px] font-mono tracking-[0.3em] uppercase text-white/20 select-none">
          {label}
        </span>
        <div className="flex-1 h-px bg-white/[0.06]" />
      </div>
      {children}
    </section>
  )
}

export default function MemoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])

  const notes = useSessionStore((s) => s.memoryNotes)
  const note = notes.find((n) => n.id === id)
  const [playingIdx, setPlayingIdx] = useState(-1)

  useEffect(() => () => { stopSpeech() }, [])

  const handleSpeak = useCallback((text: string, idx: number) => {
    stopSpeech()
    if (playingIdx === idx) {
      setPlayingIdx(-1)
      return
    }
    setPlayingIdx(idx)
    speakText(text, undefined, () => setPlayingIdx(-1))
  }, [playingIdx])

  if (!mounted) {
    return (
      <main className="w-screen h-screen bg-black flex items-center justify-center">
        <span className="text-white/15 text-xs font-mono tracking-widest animate-pulse">Loading...</span>
      </main>
    )
  }

  if (!note) {
    return (
      <main className="w-screen h-screen bg-black flex flex-col items-center justify-center gap-4">
        <p className="text-white/30 text-sm tracking-widest">This memory was not found</p>
        <Link href="/gallery"
          className="text-[10px] font-mono text-white/20 hover:text-white/50 transition-colors uppercase tracking-widest">
          Back to Gallery
        </Link>
      </main>
    )
  }

  const typeLabel = TYPE_LABEL[note.type] ?? note.type.toUpperCase()
  const typeColor = TYPE_COLOR[note.type] ?? 'text-white/40 border-white/10'
  const cover = note.particleImageUrl || note.imageUrl || note.coverUrl
  const hasConversation = note.conversation && note.conversation.length > 0
  const bodyText = note.diaryText || note.content

  return (
    <main className="relative w-screen min-h-screen bg-black overflow-y-auto overflow-x-hidden">
      <Link href="/gallery"
        className="fixed right-7 top-7 z-[90] inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-black/75 px-5
          text-xs font-mono uppercase tracking-[0.18em] text-white/70 shadow-[0_0_36px_rgba(255,255,255,0.08)]
          backdrop-blur-xl transition-all duration-200 hover:border-white/40 hover:bg-white/10 hover:text-white">
        <span className="text-xl leading-none">&lt;</span>
        Back to Gallery
      </Link>

      <div className="fixed inset-0 pointer-events-none -z-0">
        {cover && (
          <img src={cover} alt="" aria-hidden
            className="w-full h-full object-cover opacity-[0.06] blur-2xl scale-110" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/80 to-black" />
      </div>

      {cover && (
        <div className="relative w-full h-[58vh] min-h-[420px] overflow-hidden">
          <MemoryParticleCanvas
            src={cover}
            focused
            targetCount={52000}
            className="absolute inset-0 h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/10 to-black" />
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent" />
        </div>
      )}

      <div className={`relative z-10 max-w-xl mx-auto px-6 ${cover ? '-mt-20 pt-8' : 'pt-20'} pb-24`}>
        <div className="mb-4">
          <span className={`text-[9px] font-mono tracking-[0.25em] px-2 py-0.5 border rounded-full ${typeColor}`}>
            {typeLabel}
          </span>
        </div>

        <h1 className="text-3xl font-light text-white/90 leading-tight tracking-wide mb-3">
          {note.title || 'Untitled Memory'}
        </h1>

        {note.topic && (
          <p className="text-sm text-white/30 italic mb-2">{note.topic}</p>
        )}

        <p className="text-[11px] text-white/25 font-mono mb-2">
          {fmtDate(note.createdAt)} / {fmtTime(note.createdAt)}
        </p>

        {note.tags && note.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-8">
            {note.tags.map((tag) => (
              <span key={tag}
                className="text-[9px] text-white/25 border border-white/10 rounded-full px-2 py-0.5">
                {tag}
              </span>
            ))}
          </div>
        )}

        {!note.tags?.length && <div className="mb-8" />}

        {note.imageInsight && (
          <Section label="Image Insight">
            {note.imageInsight.inferredEmotion && (
              <p className="text-sm text-rose-300/50 mb-2">
                {note.imageInsight.inferredEmotion}
              </p>
            )}
            {note.imageInsight.imageSummary && (
              <p className="text-sm text-white/50 leading-relaxed">
                {note.imageInsight.imageSummary}
              </p>
            )}
            {note.imageInsight.visualElements && note.imageInsight.visualElements.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {note.imageInsight.visualElements.map((el: string, i: number) => (
                  <span key={i}
                    className="text-[9px] text-amber-300/40 border border-amber-300/10 rounded-full px-2 py-0.5">
                    {el}
                  </span>
                ))}
              </div>
            )}
          </Section>
        )}

        {note.imageReply && (
          <Section label="AI First Reply">
            <button
              type="button"
              onClick={() => handleSpeak(note.imageReply!, -2)}
              className="group/msg w-full text-left rounded-xl px-4 py-3 border border-sky-400/10 bg-sky-950/10 hover:bg-sky-950/20 transition-colors duration-200 cursor-pointer"
            >
              <div className="flex items-start gap-2">
                <SpeakerSvg active={playingIdx === -2} />
                <p className="text-sm text-white/60 leading-relaxed whitespace-pre-wrap">
                  {note.imageReply}
                </p>
              </div>
            </button>
          </Section>
        )}

        {hasConversation && (
          <Section label="Conversation">
            <div className="flex flex-col gap-3">
              {note.conversation!.map((msg, i) => {
                const isAssistant = msg.role === 'assistant'
                return isAssistant ? (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleSpeak(msg.content, i)}
                    className={`group/msg text-left rounded-xl px-4 py-3 border transition-all duration-200 cursor-pointer ${
                      playingIdx === i
                        ? 'border-sky-400/30 bg-sky-950/20'
                        : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="mt-0.5 flex-shrink-0">
                        <SpeakerSvg active={playingIdx === i} />
                      </div>
                      <div>
                        <span className="text-[9px] font-mono text-sky-300/40 tracking-wider">AI</span>
                        <p className="text-sm text-white/60 leading-relaxed whitespace-pre-wrap mt-0.5">
                          {msg.content}
                        </p>
                      </div>
                    </div>
                  </button>
                ) : (
                  <div key={i} className="rounded-xl px-4 py-3 border border-white/[0.04] bg-white/[0.01]">
                    <span className="text-[9px] font-mono text-white/20 tracking-wider">YOU</span>
                    <p className="text-sm text-white/40 leading-relaxed whitespace-pre-wrap mt-0.5">
                      {msg.content}
                    </p>
                  </div>
                )
              })}
            </div>
          </Section>
        )}

        {bodyText && (
          <Section label={note.diaryText ? 'Diary' : 'Content'}>
            <p className="text-base text-white/70 leading-[1.9] whitespace-pre-wrap font-light">
              {bodyText}
            </p>
          </Section>
        )}
      </div>
    </main>
  )
}
