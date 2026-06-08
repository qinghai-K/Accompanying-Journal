'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSessionStore, type MemoryNote } from '@/stores/sessionStore'
import MemoryNebulaScene from '@/components/gallery/MemoryNebulaScene'

function SpaceBackground() {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const stars = useMemo(() => (
    Array.from({ length: 110 }, (_, i) => {
      const a = Math.sin((i + 1) * 12.9898) * 43758.5453
      const b = Math.sin((i + 1) * 78.233) * 24634.6345
      const c = Math.sin((i + 1) * 37.719) * 13579.2468
      const r1 = a - Math.floor(a)
      const r2 = b - Math.floor(b)
      const r3 = c - Math.floor(c)
      const size = 0.7 + r3 * 1.7
      return {
        id: i,
        left: r1 * 100,
        top: r2 * 100,
        size,
        opacity: 0.10 + r2 * 0.42,
        delay: r1 * 5,
        duration: 4.5 + r3 * 6,
      }
    })
  ), [])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_43%,rgba(38,106,190,0.20),transparent_34%),radial-gradient(ellipse_at_31%_60%,rgba(128,68,206,0.14),transparent_33%),radial-gradient(ellipse_at_71%_33%,rgba(60,196,228,0.11),transparent_30%),linear-gradient(to_bottom,#02030b_0%,#010106_54%,#000_100%)]" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/80 to-transparent" />
      {mounted && stars.map((star) => (
        <span
          key={star.id}
          className="absolute rounded-full bg-white"
          style={{
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: star.size,
            height: star.size,
            opacity: star.opacity,
            animation: `twinkle ${star.duration}s ease-in-out ${star.delay}s infinite alternate`,
            boxShadow: '0 0 9px rgba(180,220,255,0.55)',
          }}
        />
      ))}
    </div>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function memorySrc(note: MemoryNote) {
  return note.particleImageUrl || note.imageUrl || note.coverUrl
}

export default function GalleryPage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [current, setCurrent] = useState(0)
  const wheelLock = useRef(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const rawNotes = useSessionStore((s) => s.memoryNotes)
  const deleteMemoryNote = useSessionStore((s) => s.deleteMemoryNote)
  const notes = useMemo(
    () => [...rawNotes]
      .filter((note) => Boolean(memorySrc(note)))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [rawNotes],
  )
  const memoryItems = useMemo(
    () => notes.map((note) => ({ note, src: memorySrc(note)! })),
    [notes],
  )

  useEffect(() => {
    setCurrent((prev) => Math.min(prev, Math.max(0, notes.length - 1)))
  }, [notes.length])

  const goTo = useCallback((next: number) => {
    if (notes.length === 0) return
    setCurrent(Math.max(0, Math.min(notes.length - 1, next)))
  }, [notes.length])

  const handlePrev = useCallback(() => goTo(current - 1), [current, goTo])
  const handleNext = useCallback(() => goTo(current + 1), [current, goTo])
  const handleDelete = useCallback(() => {
    const target = notes[current]
    if (!target) return
    deleteMemoryNote(target.id)
    setCurrent((prev) => Math.max(0, Math.min(prev, notes.length - 2)))
  }, [current, deleteMemoryNote, notes])

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (notes.length <= 1) return
      e.preventDefault()
      if (wheelLock.current) return
      const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      if (Math.abs(delta) < 8) return
      wheelLock.current = true
      setCurrent((prev) => {
        if (delta > 0) return Math.min(notes.length - 1, prev + 1)
        return Math.max(0, prev - 1)
      })
      window.setTimeout(() => {
        wheelLock.current = false
      }, 720)
    }

    window.addEventListener('wheel', onWheel, { passive: false })
    return () => window.removeEventListener('wheel', onWheel)
  }, [notes.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') handlePrev()
      if (e.key === 'ArrowRight') handleNext()
      if (e.key === 'Enter' && notes[current]) router.push(`/gallery/${notes[current].id}`)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, handleNext, handlePrev, notes, router])

  const active = notes[current]

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-black text-white">
      <SpaceBackground />

      <header className="absolute left-0 right-0 top-0 z-30 flex items-center justify-between px-7 py-6">
        <div>
          <h1 className="text-sm font-light uppercase tracking-[0.32em] text-white/65">Memory Gallery</h1>
          <p className="mt-1 text-[10px] tracking-[0.28em] text-white/25">3D MEMORY ARCHIVE</p>
        </div>
        <Link
          href="/studio"
          className="button button-sm h-12 font-mono tracking-[0.12em] text-[11px]"
        >
          <span className="text-xl leading-none">&lt;</span>
          Back
        </Link>
      </header>

      {!mounted && (
        <div className="flex h-full items-center justify-center">
          <span className="animate-pulse text-xs font-mono tracking-widest text-white/15">Loading...</span>
        </div>
      )}

      {mounted && notes.length === 0 && (
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4">
          <p className="text-sm font-light tracking-widest text-white/25">No memories yet</p>
          <Link
            href="/studio"
            className="button button-sm h-11 font-mono tracking-[0.12em] text-[11px]"
          >
            Back to Studio
          </Link>
        </div>
      )}

      {mounted && notes.length > 0 && (
        <>
          <section className="absolute inset-0 z-10">
            <MemoryNebulaScene
              items={memoryItems}
              current={current}
              onOpen={(id) => router.push(`/gallery/${id}`)}
            />
          </section>

          <button
            type="button"
            onClick={handlePrev}
            disabled={current === 0}
            aria-label="Previous memory"
            className="button button-icon !absolute left-7 top-1/2 z-30 -translate-y-1/2 font-light disabled:cursor-not-allowed disabled:opacity-20"
          >
            &lt;
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={current === notes.length - 1}
            aria-label="Next memory"
            className="button button-icon !absolute right-7 top-1/2 z-30 -translate-y-1/2 font-light disabled:cursor-not-allowed disabled:opacity-20"
          >
            &gt;
          </button>

          <footer className="absolute bottom-0 left-0 right-0 z-30 px-7 pb-8">
            <div className="mx-auto flex max-w-3xl flex-col items-center gap-3">
              <div className="flex max-w-full items-center justify-center gap-4">
                <p className="truncate text-2xl font-light tracking-wide text-white/90 drop-shadow-[0_0_18px_rgba(145,205,255,0.3)]">
                  {active?.title || 'Untitled Memory'}
                </p>
                {active && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="button button-xs shrink-0 font-mono tracking-[0.16em]"
                    aria-label="Delete memory"
                  >
                    Delete Memory
                  </button>
                )}
              </div>
              {active && (
                <p className="text-[11px] font-mono tracking-[0.2em] text-white/32">
                  {formatDate(active.createdAt)} / {String(current + 1).padStart(2, '0')} / {String(notes.length).padStart(2, '0')}
                </p>
              )}
            </div>
          </footer>
        </>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes twinkle {
          from { transform: scale(0.65); opacity: 0.12; }
          to { transform: scale(1.18); opacity: 0.62; }
        }
      ` }} />
    </main>
  )
}
