'use client'

interface Props {
  current: number
  total: number
  onPrev: () => void
  onNext: () => void
}

export default function GalleryNav({ current, total, onPrev, onNext }: Props) {
  if (total === 0) return null

  return (
    <div className="flex items-center gap-6 select-none">
      {/* Left arrow */}
      <button
        onClick={onPrev}
        disabled={current === 0}
        aria-label="Previous memory"
        className="w-8 h-8 flex items-center justify-center rounded-full
          border border-white/10 text-white/30
          hover:text-white/70 hover:border-white/25
          disabled:opacity-20 disabled:cursor-not-allowed
          transition-all duration-200"
      >
        ‹
      </button>

      {/* Dots + counter */}
      <div className="flex flex-col items-center gap-2">
        {/* Dots */}
        <div className="flex items-center gap-1.5">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className={`rounded-full transition-all duration-300 ${
                i === current
                  ? 'w-4 h-1.5 bg-white/60'
                  : 'w-1.5 h-1.5 bg-white/15'
              }`}
            />
          ))}
        </div>
        {/* Counter */}
        <span className="text-[9px] font-mono text-white/20 tabular-nums tracking-widest">
          {String(current + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </span>
      </div>

      {/* Right arrow */}
      <button
        onClick={onNext}
        disabled={current === total - 1}
        aria-label="Next memory"
        className="w-8 h-8 flex items-center justify-center rounded-full
          border border-white/10 text-white/30
          hover:text-white/70 hover:border-white/25
          disabled:opacity-20 disabled:cursor-not-allowed
          transition-all duration-200"
      >
        ›
      </button>
    </div>
  )
}
