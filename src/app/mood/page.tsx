'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import type { MoodRecord, MoodSource } from '@/lib/mood/fusion'

const DEMO_NOW = '2026-06-17T01:18:00+08:00'
const DAY_MS = 1000 * 60 * 60 * 24

const starterRecords: MoodRecord[] = [
  {
    id: 'demo_mon',
    text: '今天有点想念以前的地方，但那张照片让我慢慢平静下来。',
    source: 'photo',
    timestamp: new Date(new Date(DEMO_NOW).getTime() - DAY_MS * 5).toISOString(),
    model: 'demo-seed',
    usedFallback: false,
    emotions: [{ label: 'sadness', score: 0.58 }, { label: 'love', score: 0.24 }, { label: 'neutral', score: 0.18 }],
    primaryEmotion: 'sadness',
    confidence: 0.58,
    valence: -0.33,
    arousal: 0.38,
    rawMoodScore: 35,
    moodScore: 38,
    trend: 'stable',
    cause: '上传的记忆里包含想念和依恋，所以情绪偏低但仍然柔和。',
    suggestion: '把这段温柔的记忆保存到回廊里，再配一首慢歌，不必一个人把它压在心里。',
  },
  {
    id: 'demo_wed',
    text: '记忆花园里的对话让我慢了下来。',
    source: 'garden',
    timestamp: new Date(new Date(DEMO_NOW).getTime() - DAY_MS * 3).toISOString(),
    model: 'demo-seed',
    usedFallback: false,
    emotions: [{ label: 'gratitude', score: 0.46 }, { label: 'neutral', score: 0.34 }, { label: 'love', score: 0.2 }],
    primaryEmotion: 'gratitude',
    confidence: 0.46,
    valence: 0.47,
    arousal: 0.35,
    rawMoodScore: 68,
    moodScore: 55,
    trend: 'rising',
    cause: '记忆花园的对话带来了被理解和被支持的感觉。',
    suggestion: '可以把这一刻做成时间胶囊，让这份正向记忆在以后重新回来。',
  },
  {
    id: 'demo_today',
    text: '我还是有压力，但音乐让今晚变得柔软了一点。',
    source: 'music',
    timestamp: new Date(DEMO_NOW).toISOString(),
    model: 'demo-seed',
    usedFallback: false,
    emotions: [{ label: 'frustration', score: 0.44 }, { label: 'love', score: 0.31 }, { label: 'neutral', score: 0.25 }],
    primaryEmotion: 'frustration',
    confidence: 0.44,
    valence: -0.15,
    arousal: 0.49,
    rawMoodScore: 43,
    moodScore: 50,
    trend: 'stable',
    cause: '音乐互动里有压力，也有被安抚后的缓和。',
    suggestion: '选一首安静的 Moonbeat 歌曲，再写一句短日记，让情绪轨迹更稳定。',
  },
]

const sourceOptions: Array<{ value: MoodSource; label: string }> = [
  { value: 'manual', label: '手动记录' },
  { value: 'chat', label: '主对话' },
  { value: 'garden', label: '记忆花园' },
  { value: 'photo', label: '照片记忆' },
  { value: 'diary', label: '日记' },
  { value: 'music', label: '音乐电台' },
]

const examples = [
  '今天我有点想家，也有点害怕自己做不好比赛。',
  '今晚数字人的回应让我没有那么孤单。',
  '下课后很累，但一首老歌让回忆变得温暖了一点。',
]

function formatTime(value: string) {
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

function moodTone(score: number) {
  if (score >= 70) return '连结感强'
  if (score >= 55) return '正在恢复'
  if (score >= 42) return '情绪混合'
  if (score >= 28) return '偏沉重'
  return '需要关注'
}

export default function MoodPage() {
  const [records, setRecords] = useState<MoodRecord[]>(starterRecords)
  const [text, setText] = useState(examples[0])
  const [source, setSource] = useState<MoodSource>('manual')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const latest = records[records.length - 1]
  const polyline = useMemo(() => {
    const points = records.slice(-8)
    if (points.length === 1) return `24,${128 - points[0].moodScore}`
    const step = 480 / Math.max(1, points.length - 1)
    return points.map((point, index) => `${index * step + 24},${128 - point.moodScore}`).join(' ')
  }, [records])

  const analyzeMood = async () => {
    const cleanText = text.trim()
    if (!cleanText || loading) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/mood/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          source,
          previousScores: records.map((record) => record.moodScore),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? `Mood API ${res.status}`)
      setRecords((items) => [...items, data.record].slice(-10))
    } catch (err) {
      setError(err instanceof Error ? err.message : '情绪分析失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080606] px-5 py-6 text-white sm:px-8">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_14%,rgba(193,163,98,0.2),transparent_26%),radial-gradient(circle_at_76%_54%,rgba(255,122,143,0.14),transparent_30%),linear-gradient(to_bottom,#090606_0%,#030202_72%,#000_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:44px_44px] opacity-30" />

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-48px)] max-w-6xl flex-col">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.34em] text-[rgb(193,163,98)]/75">论文启发的情绪轨迹</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[0.18em] text-white sm:text-5xl">情绪追踪</h1>
          </div>
          <Link href="/studio" className="button button-sm">
            <span className="text-lg leading-none">&lt;</span>
            返回
          </Link>
        </header>

        <section className="mt-10 grid flex-1 gap-5 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="rounded-[28px] border border-white/10 bg-black/28 p-5 shadow-[0_30px_90px_rgba(0,0,0,0.36)] backdrop-blur-xl sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm tracking-[0.2em] text-white/38">情绪轨迹融合算法</p>
                <h2 className="mt-2 text-2xl font-medium tracking-[0.08em] text-white">
                  {latest.primaryEmotion} / {moodTone(latest.moodScore)}
                </h2>
              </div>
              <div className="rounded-full border border-[rgb(193,163,98)]/45 px-4 py-2 text-sm text-[rgb(193,163,98)]">
                分数：{latest.moodScore} / 100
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
                <polyline points={polyline} fill="none" stroke="url(#moodLine)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                {records.slice(-8).map((point, index, list) => {
                  const step = 480 / Math.max(1, list.length - 1)
                  const x = list.length === 1 ? 24 : index * step + 24
                  const y = 128 - point.moodScore
                  return (
                    <g key={point.id}>
                      <circle cx={x} cy={y} r="7" fill="#080606" stroke="#f1c97d" strokeWidth="3" />
                      <text x={x} y="146" textAnchor="middle" fill="rgba(255,255,255,0.52)" fontSize="12">
                        {point.moodScore}
                      </text>
                      <text x={x} y={Math.max(16, y - 16)} textAnchor="middle" fill="rgba(255,255,255,0.76)" fontSize="12">
                        {point.primaryEmotion}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/8 bg-black/22 px-4 py-4">
                <p className="text-xs tracking-[0.18em] text-white/30">情绪效价</p>
                <p className="mt-3 text-xl font-medium text-white">{latest.valence}</p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-black/22 px-4 py-4">
                <p className="text-xs tracking-[0.18em] text-white/30">唤醒度</p>
                <p className="mt-3 text-xl font-medium text-white">{latest.arousal}</p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-black/22 px-4 py-4">
                <p className="text-xs tracking-[0.18em] text-white/30">趋势</p>
                <p className="mt-3 text-xl font-medium capitalize text-white">{latest.trend}</p>
              </div>
            </div>

            <section className="mt-6 rounded-2xl border border-white/8 bg-black/24 p-4">
              <div className="flex flex-wrap gap-2">
                {sourceOptions.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setSource(item.value)}
                    className={`rounded-full border px-3 py-2 text-xs tracking-[0.08em] transition ${
                      source === item.value ? 'border-[rgb(193,163,98)] bg-[rgb(193,163,98)]/15 text-[rgb(245,214,148)]' : 'border-white/10 text-white/55 hover:border-white/25'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="mt-4 min-h-28 w-full resize-none rounded-2xl border border-white/10 bg-black/35 p-4 text-sm leading-6 text-white outline-none placeholder:text-white/28 focus:border-[rgb(193,163,98)]/60"
                placeholder="写下一句情绪记录、聊天片段、日记片段或记忆描述..."
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {examples.map((item) => (
                    <button key={item} type="button" onClick={() => setText(item)} className="text-xs text-white/38 underline-offset-4 hover:text-white/70 hover:underline">
                      示例
                    </button>
                  ))}
                </div>
                <button type="button" onClick={analyzeMood} disabled={loading || !text.trim()} className="button button-sm disabled:cursor-not-allowed disabled:opacity-45">
                  {loading ? '分析中...' : '分析情绪'}
                </button>
              </div>
              {error && <p className="mt-3 text-sm text-red-300/80">{error}</p>}
            </section>
          </div>

          <aside className="flex flex-col gap-5">
            <section className="rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl sm:p-6">
              <p className="text-xs tracking-[0.24em] text-[rgb(193,163,98)]/70">模型</p>
              <h2 className="mt-3 text-xl font-medium tracking-[0.08em]">开源情绪分类模型</h2>
              <p className="mt-5 text-sm leading-7 text-white/62">
                {latest.model === 'demo-seed' ? '已接入 tabularisai/multilingual-emotion-classification。' : latest.model}
              </p>
              <div className="mt-4 rounded-2xl border border-white/8 bg-white/[0.035] p-4 text-xs leading-6 text-white/50">
                {latest.usedFallback ? '当前使用备用模式，因为本地模型或网络暂时不可用。' : '模型概率会结合来源权重和时间平滑进行融合。'}
              </div>
            </section>

            <section className="rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl sm:p-6">
              <p className="text-xs tracking-[0.24em] text-[rgb(193,163,98)]/70">解释</p>
              <h2 className="mt-3 text-xl font-medium tracking-[0.08em]">原因与陪伴建议</h2>
              <p className="mt-5 text-sm leading-7 text-white/62">{latest.cause}</p>
              <p className="mt-4 rounded-2xl border border-[rgb(193,163,98)]/18 bg-[rgb(193,163,98)]/8 p-4 text-sm leading-7 text-[rgb(245,214,148)]/82">
                {latest.suggestion}
              </p>
            </section>

            <section className="rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl sm:p-6">
              <p className="text-xs tracking-[0.24em] text-[rgb(193,163,98)]/70">时间线</p>
              <div className="mt-5 space-y-3">
                {records.slice(-4).reverse().map((record) => (
                  <div key={record.id} className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium capitalize text-white">{record.primaryEmotion}</p>
                      <span className="text-xs text-white/32">{formatTime(record.timestamp)}</span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-white/48">{record.text}</p>
                    <div className="mt-3 flex items-center gap-2 text-xs text-white/34">
                      <span>{record.source}</span>
                      <span>/</span>
                      <span>{record.moodScore}</span>
                      <span>/</span>
                      <span>{Math.round(record.confidence * 100)}%</span>
                    </div>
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
