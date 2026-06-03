'use client'

import Link from 'next/link'

export default function MoodLink() {
  return (
    <Link
      href="/mood"
      className="button button-sm group font-mono tracking-[0.12em] select-none text-[11px]"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3.5 w-3.5 opacity-30 transition-opacity duration-300 group-hover:opacity-60"
      >
        <path d="M3 12h3l2-5 4 10 3-7 2 2h4" />
      </svg>
      Mood Trace
    </Link>
  )
}
