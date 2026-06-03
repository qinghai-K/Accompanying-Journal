'use client'

import Link from 'next/link'

export default function GardenLink() {
  return (
    <Link
      href="/garden"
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
        <path d="M12 21c4.5-4.1 7-7.4 7-11a7 7 0 0 0-14 0c0 3.6 2.5 6.9 7 11Z" />
        <path d="M9.5 10.5c.7.7 1.5 1 2.5 1s1.8-.3 2.5-1" />
        <path d="M9 8h.01" />
        <path d="M15 8h.01" />
      </svg>
      Companion Garden
    </Link>
  )
}
