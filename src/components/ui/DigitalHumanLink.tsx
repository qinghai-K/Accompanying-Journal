'use client'

import Link from 'next/link'

export default function DigitalHumanLink() {
  return (
    <Link
      href="/demo"
      className="button button-sm group whitespace-nowrap font-mono tracking-[0.08em] select-none text-[11px]"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
        strokeLinecap="round" strokeLinejoin="round"
        className="w-3.5 h-3.5 opacity-30 group-hover:opacity-60 transition-opacity duration-300">
        <path d="M12 2a4 4 0 0 1 4 4v2a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4z" />
        <path d="M6 21v-2a6 6 0 0 1 12 0v2" />
      </svg>
      Emotional Guide
    </Link>
  )
}
