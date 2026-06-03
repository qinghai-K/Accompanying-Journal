'use client'

import Link from 'next/link'

export default function CapsuleLink() {
  return (
    <Link
      href="/capsule"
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
        <path d="M6 3h12" />
        <path d="M8 3v5c0 1.2.6 2.3 1.6 3L12 12.5l2.4-1.5A3.6 3.6 0 0 0 16 8V3" />
        <path d="M8 21v-5c0-1.2.6-2.3 1.6-3L12 11.5l2.4 1.5A3.6 3.6 0 0 1 16 16v5" />
        <path d="M6 21h12" />
      </svg>
      Memory Capsule
    </Link>
  )
}
