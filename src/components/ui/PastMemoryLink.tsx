'use client'

import Link from 'next/link'
import { useSessionStore } from '@/stores/sessionStore'

export default function PastMemoryLink() {
  const count = useSessionStore((s) => s.memoryNotes.length)
  if (count === 0) return null

  return (
    <Link
      href="/gallery"
      className="button button-sm group font-mono tracking-[0.12em] select-none text-[11px]"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
        strokeLinecap="round" strokeLinejoin="round"
        className="w-3.5 h-3.5 opacity-30 group-hover:opacity-60 transition-opacity duration-300">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
      Memory Gallery
      <span className="text-[9px] tabular-nums opacity-60">{count}</span>
    </Link>
  )
}
