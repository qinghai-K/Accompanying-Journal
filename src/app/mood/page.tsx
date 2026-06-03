import Link from 'next/link'

const emotionPoints = [
  { label: 'Mon', mood: 'Low', value: 38 },
  { label: 'Tue', mood: 'Missing', value: 48 },
  { label: 'Wed', mood: 'Calm', value: 58 },
  { label: 'Thu', mood: 'Lonely', value: 42 },
  { label: 'Fri', mood: 'At Ease', value: 66 },
  { label: 'Today', mood: 'Accompanied', value: 74 },
]

const suggestions = [
  {
    title: 'Leave a Memory',
    text: 'Write one image from today into the Memory Gallery, turning it into a gentle moment you can revisit.',
  },
  {
    title: 'Talk With the Character',
    text: 'Go to the Companion Garden and say something you miss, so the response does not stay only in your heart.',
  },
  {
    title: 'Listen to a Slow Song',
    text: 'Let Moonbeat play something soothing, and slowly bring attention back to breathing and the present.',
  },
]

export default function MoodPage() {
  const polyline = emotionPoints
    .map((point, index) => `${index * 96 + 24},${128 - point.value}`)
    .join(' ')

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080606] px-5 py-6 text-white sm:px-8">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_18%,rgba(193,163,98,0.22),transparent_26%),radial-gradient(circle_at_72%_58%,rgba(255,122,143,0.16),transparent_30%),linear-gradient(to_bottom,#090606_0%,#030202_72%,#000_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:44px_44px] opacity-30" />

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-48px)] max-w-6xl flex-col">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.34em] text-[rgb(193,163,98)]/75">EMOTIONAL TRACE</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[0.18em] text-white sm:text-5xl">
              Mood Trace
            </h1>
          </div>
          <Link href="/studio" className="button button-sm">
            <span className="text-lg leading-none">&lt;</span>
            Back
          </Link>
        </header>

        <section className="mt-10 grid flex-1 gap-5 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="rounded-[28px] border border-white/10 bg-black/28 p-5 shadow-[0_30px_90px_rgba(0,0,0,0.36)] backdrop-blur-xl sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm tracking-[0.2em] text-white/38">This Week's Emotional Changes</p>
                <h2 className="mt-2 text-2xl font-medium tracking-[0.08em] text-white">From Missing to Accompanied</h2>
              </div>
              <div className="rounded-full border border-[rgb(193,163,98)]/45 px-4 py-2 text-sm text-[rgb(193,163,98)]">
                Today: Accompanied
              </div>
            </div>

            <div className="mt-8 overflow-hidden rounded-2xl border border-white/8 bg-white/[0.035] p-4">
              <svg viewBox="0 0 528 150" className="h-56 w-full overflow-visible" role="img" aria-label="Mood curve">
                <defs>
                  <linearGradient id="moodLine" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0%" stopColor="#8fb8ff" />
                    <stop offset="52%" stopColor="#f1c97d" />
                    <stop offset="100%" stopColor="#ff9faf" />
                  </linearGradient>
                </defs>
                {[24, 120, 216, 312, 408, 504].map((x) => (
                  <line key={x} x1={x} y1="16" x2={x} y2="132" stroke="rgba(255,255,255,0.07)" />
                ))}
                <polyline
                  points={polyline}
                  fill="none"
                  stroke="url(#moodLine)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {emotionPoints.map((point, index) => {
                  const x = index * 96 + 24
                  const y = 128 - point.value
                  return (
                    <g key={point.label}>
                      <circle cx={x} cy={y} r="7" fill="#080606" stroke="#f1c97d" strokeWidth="3" />
                      <text x={x} y="146" textAnchor="middle" fill="rgba(255,255,255,0.52)" fontSize="12">
                        {point.label}
                      </text>
                      <text x={x} y={Math.max(16, y - 16)} textAnchor="middle" fill="rgba(255,255,255,0.76)" fontSize="12">
                        {point.mood}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {emotionPoints.slice(-3).map((point) => (
                <div key={point.label} className="rounded-2xl border border-white/8 bg-black/22 px-4 py-4">
                  <p className="text-xs tracking-[0.18em] text-white/30">{point.label}</p>
                  <p className="mt-3 text-xl font-medium text-white">{point.mood}</p>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/8">
                    <div
                      className="h-full rounded-full bg-[rgb(193,163,98)]"
                      style={{ width: `${point.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="flex flex-col gap-5">
            <section className="rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl sm:p-6">
              <p className="text-xs tracking-[0.24em] text-[rgb(193,163,98)]/70">TODAY</p>
              <h2 className="mt-3 text-2xl font-medium tracking-[0.08em]">Today's Mood Summary</h2>
              <p className="mt-5 text-sm leading-7 tracking-[0.08em] text-white/62">
                Today's expression carries some longing, but also the strength to keep connecting with life. You are not rushing to escape emotion; you are slowly arranging memories into a place where they can rest.
              </p>
            </section>

            <section className="rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl sm:p-6">
              <p className="text-xs tracking-[0.24em] text-[rgb(193,163,98)]/70">HEALING</p>
              <h2 className="mt-3 text-2xl font-medium tracking-[0.08em]">Healing Suggestions</h2>
              <div className="mt-5 space-y-4">
                {suggestions.map((item) => (
                  <div key={item.title} className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                    <h3 className="text-base font-medium text-white">{item.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-white/55">{item.text}</p>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </section>
      </div>
    </main>
  )
}
