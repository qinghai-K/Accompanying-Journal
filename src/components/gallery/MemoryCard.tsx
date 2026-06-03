'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSessionStore, type MemoryNote } from '@/stores/sessionStore'
import MemoryParticleCanvas from './MemoryParticleCanvas'

const TYPE_LABEL: Record<string, string> = {
  diary:           'DIARY',
  memory:          'MEMORY',
  'image-insight': 'INSIGHT',
}

const TYPE_COLOR: Record<string, string> = {
  diary:           'text-rose-300/70 border-rose-300/30',
  memory:          'text-sky-300/70  border-sky-300/30',
  'image-insight': 'text-amber-300/70 border-amber-300/30',
}

const TYPE_BORDER_FOCUSED: Record<string, string> = {
  diary:           'border-rose-400/25',
  memory:          'border-sky-400/25',
  'image-insight': 'border-amber-400/25',
}

function formatDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}

function formatTime(iso: string) {
  const d = new Date(iso)
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

function excerpt(text: string, max = 160) {
  return text.length <= max ? text : text.slice(0, max).trimEnd() + '…'
}

interface Props {
  note: MemoryNote
  index: number
  isFocused?: boolean
  onDelete?: (id: string) => void
}

export default function MemoryCard({ note, index, isFocused = false, onDelete }: Props) {
  const deleteMemoryNote = useSessionStore((s) => s.deleteMemoryNote)
  const [confirming, setConfirming] = useState(false)

  const typeLabel = TYPE_LABEL[note.type] ?? note.type.toUpperCase()
  const typeColor = TYPE_COLOR[note.type] ?? 'text-white/50 border-white/15'
  const borderFocused = TYPE_BORDER_FOCUSED[note.type] ?? 'border-white/15'

  useEffect(() => {
    if (!isFocused) setConfirming(false)
  }, [isFocused])

  const handleDelete = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (confirming) {
      deleteMemoryNote(note.id)
      onDelete?.(note.id)
    } else {
      setConfirming(true)
    }
  }

  const handleCancel = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setConfirming(false)
  }

  const bodyText = note.diaryText || note.content

  const particleSrc = note.particleImageUrl || note.imageUrl || note.coverUrl

  return (
    <Link
      href={`/gallery/${note.id}`}
      data-memory-card
      data-memory-id={note.id}
      className="block group flex-shrink-0 w-[75vw] max-w-md
        select-none outline-none focus-visible:ring-2 focus-visible:ring-white/20 rounded-2xl"
      style={{
        transform: isFocused ? 'scale(1)' : 'scale(0.88)',
        opacity: isFocused ? 1 : 0.65,
        filter: isFocused ? 'none' : 'blur(1.5px)',
        transition: 'transform 500ms ease-out, opacity 500ms ease-out, filter 500ms ease-out',
      }}
    >
      {/* ── Card body: matches homepage AiBubble / DiaryCard style ── */}
      <div
        className={`relative w-full h-[65vh] max-h-[560px] rounded-2xl overflow-hidden
          ${isFocused ? borderFocused : 'border-white/10'} border
          bg-black/75 backdrop-blur-xl
          transition-all duration-500 ease-out`}
        style={{
          boxShadow: isFocused
            ? '0 0 80px rgba(94,180,255,0.18), 0 0 160px rgba(255,255,255,0.05), inset 0 1px 0 rgba(255,255,255,0.08)'
            : '0 4px 40px rgba(0,0,0,0.45)',
          transformStyle: 'preserve-3d',
        }}
      >
        {/* 3D particle memory rebuilt from the saved image */}
        {particleSrc ? (
          <div className="absolute inset-0">
            <MemoryParticleCanvas
              src={particleSrc}
              focused={isFocused}
              targetCount={isFocused ? 30000 : 18000}
              className="h-full w-full"
            />
          </div>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-white/[0.03] via-transparent to-transparent" />
        )}

        {/* Bottom gradient for text readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/10 to-transparent" />
        <div className="absolute inset-0 pointer-events-none opacity-80"
          style={{
            background: 'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.14), transparent 18%), radial-gradient(circle at 50% 50%, rgba(125,190,255,0.16), transparent 42%)',
            mixBlendMode: 'screen',
          }}
        />
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle,_rgba(255,255,255,0.32)_0_1px,_transparent_1.5px)] bg-[length:18px_18px] opacity-[0.08]" />

        {/* Subtle edge highlights (matches homepage panel style) */}
        <div className="absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-white/[0.08] to-transparent" />

        {/* ── Top bar: type badge + index + delete ── */}
        <div className="absolute top-5 left-5 right-5 flex items-center justify-between">
          <span className={`text-[9px] font-mono tracking-[0.25em] px-2 py-0.5 border rounded-full ${typeColor}`}>
            {typeLabel}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-white/30 font-mono tabular-nums">
              #{String(index + 1).padStart(2, '0')}
            </span>
            {isFocused && (
              confirming ? (
                <div className="flex items-center gap-1.5">
                  <button onClick={handleDelete}
                    className="text-[10px] font-mono tracking-wide px-3 py-1 rounded-full
                      border border-red-400/40 text-red-300/90 bg-red-950/60
                      hover:bg-red-900/70 transition-colors">
                    Confirm Delete
                  </button>
                  <button onClick={handleCancel}
                    className="text-[10px] font-mono tracking-wide px-3 py-1 rounded-full
                      border border-white/15 text-white/40
                      hover:text-white/70 transition-colors">
                    Cancel
                  </button>
                </div>
              ) : (
                <button onClick={handleDelete}
                  className="w-7 h-7 flex items-center justify-center rounded-full
                    bg-white/5 border border-white/10
                    text-white/30 hover:text-red-300/80 hover:border-red-400/30 hover:bg-red-950/40
                    transition-all duration-200"
                  aria-label="Delete memory">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                  </svg>
                </button>
              )
            )}
          </div>
        </div>

        {/* ── Bottom content area ── */}
        <div className="absolute bottom-0 left-0 right-0 px-6 pb-6 flex flex-col gap-2.5">
          {/* Tags */}
          {note.tags && note.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {note.tags.slice(0, 4).map((tag) => (
                <span key={tag}
                  className="text-[9px] text-white/35 border border-white/10 rounded-full px-2.5 py-0.5
                    bg-white/[0.03]">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Title — high contrast like homepage text-white/85 */}
          <h2 className="text-xl font-light text-white/90 leading-snug tracking-wide line-clamp-2">
            {note.title || 'Untitled Memory'}
          </h2>

          {/* Body text — readable contrast */}
          {bodyText && (
            <p className="text-sm text-white/60 leading-relaxed line-clamp-4">
              {excerpt(bodyText)}
            </p>
          )}

          {/* Footer: date + VIEW */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-white/30 font-mono">{formatDate(note.createdAt)}</span>
              <span className="text-[10px] text-white/20 font-mono">{formatTime(note.createdAt)}</span>
            </div>
            <span className="text-white/30 text-xs font-mono tracking-widest
              group-hover:text-white/60 transition-colors duration-300">
              VIEW →
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}
