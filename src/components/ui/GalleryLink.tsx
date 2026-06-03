'use client'

import Link from 'next/link'
import { useSessionStore } from '@/stores/sessionStore'

export default function GalleryLink() {
  const count = useSessionStore((s) => s.memoryNotes.length)
  if (count === 0) return null

  return (
    <Link
      href="/gallery"
      className="flex items-center gap-2 px-3.5 py-1.5
        rounded-full
        border border-white/[0.10]
        bg-white/[0.03] backdrop-blur-xl
        text-[10px] font-mono tracking-[0.2em] text-white/25
        hover:text-white/55 hover:border-white/20 hover:bg-white/[0.06]
        transition-all duration-200 select-none"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-white/15 flex-shrink-0" />
      GALLERY
      <span className="text-[9px] text-white/15 tabular-nums">{count}</span>
    </Link>
  )
}
