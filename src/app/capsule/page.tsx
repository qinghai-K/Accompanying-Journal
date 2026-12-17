'use client'

import Link from 'next/link'
import { FormEvent, useMemo, useState } from 'react'

type Capsule = {
  id: number
  title: string
  openDate: string
  note: string
  photoName: string
  audioName: string
  scene: 'Emotional Guide' | 'Companion Garden'
}

const initialCapsules: Capsule[] = [
  {
    id: 1,
    title: '生日那天打开',
    openDate: '2026-08-12',
    note: '把今天没能说出口的话留下来，等生日那天让情感数字人读给我听。',
    photoName: 'family-birthday.jpg',
    audioName: 'voice-memory.wav',
    scene: 'Emotional Guide',
  },
  {
    id: 2,
    title: '中秋月光',
    openDate: '2026-09-25',
    note: '我想在记忆花园里再次看到那张照片，也想听见一句熟悉的问候。',
    photoName: 'moon-night.png',
    audioName: '',
    scene: 'Companion Garden',
  },
]

function formatDate(value: string) {
  if (!value) return '未设置'
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
}

function sceneLabel(scene: Capsule['scene']) {
  return scene === 'Companion Garden' ? '记忆花园' : '情感数字人'
}

function isOpened(value: string) {
  if (!value) return false
  const today = new Date()
  const target = new Date(`${value}T23:59:59`)
  return target.getTime() <= today.getTime()
}

export default function CapsulePage() {
  const [capsules, setCapsules] = useState<Capsule[]>(initialCapsules)
  const [title, setTitle] = useState('')
  const [openDate, setOpenDate] = useState('')
  const [note, setNote] = useState('')
  const [scene, setScene] = useState<Capsule['scene']>('Companion Garden')
  const [photoName, setPhotoName] = useState('')
  const [audioName, setAudioName] = useState('')

  const nextCapsule = useMemo(() => {
    return capsules
      .filter((capsule) => !isOpened(capsule.openDate))
      .sort((a, b) => new Date(a.openDate).getTime() - new Date(b.openDate).getTime())[0]
  }, [capsules])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanTitle = title.trim()
    const cleanNote = note.trim()
    if (!cleanTitle || !openDate || !cleanNote) return

    setCapsules((current) => [
      {
        id: Date.now(),
        title: cleanTitle,
        openDate,
        note: cleanNote,
        photoName,
        audioName,
        scene,
      },
      ...current,
    ])
    setTitle('')
    setOpenDate('')
    setNote('')
    setScene('Companion Garden')
    setPhotoName('')
    setAudioName('')
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080607] px-5 py-6 text-white sm:px-8">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_24%_18%,rgba(193,163,98,0.24),transparent_26%),radial-gradient(circle_at_74%_46%,rgba(148,101,255,0.16),transparent_32%),radial-gradient(circle_at_50%_88%,rgba(255,174,127,0.14),transparent_34%),linear-gradient(to_bottom,#090607_0%,#030202_78%,#000_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(115deg,transparent_0%,rgba(255,255,255,0.045)_46%,transparent_47%,transparent_100%)] bg-[size:120px_120px] opacity-30" />

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-48px)] max-w-6xl flex-col">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.34em] text-[rgb(193,163,98)]/75">记忆胶囊</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[0.14em] text-white sm:text-5xl">
              记忆时间胶囊
            </h1>
          </div>
          <Link href="/studio" className="button button-sm">
            <span className="text-lg leading-none">&lt;</span>
            返回
          </Link>
        </header>

        <section className="mt-10 grid flex-1 gap-5 lg:grid-cols-[0.78fr_1.22fr]">
          <form
            onSubmit={handleSubmit}
            className="rounded-[28px] border border-white/10 bg-black/30 p-5 shadow-[0_30px_90px_rgba(0,0,0,0.36)] backdrop-blur-xl sm:p-6"
          >
            <p className="text-xs tracking-[0.24em] text-[rgb(193,163,98)]/70">创建</p>
            <h2 className="mt-3 text-2xl font-medium tracking-[0.08em]">封存一段未来再打开的记忆</h2>
            <p className="mt-4 text-sm leading-7 text-white/52">
              把照片、语音、文字和角色对话放进胶囊，在生日、纪念日或节日通过情感数字人或记忆花园重新打开。
            </p>

            <label className="mt-6 block text-sm text-white/62">
              胶囊标题
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="例如：下一个生日打开"
                className="mt-2 h-12 w-full rounded-2xl border border-white/10 bg-white/[0.035] px-4 text-sm text-white outline-none transition focus:border-[rgb(193,163,98)]/70"
              />
            </label>

            <label className="mt-4 block text-sm text-white/62">
              打开日期
              <input
                type="date"
                value={openDate}
                onChange={(event) => setOpenDate(event.target.value)}
                className="mt-2 h-12 w-full rounded-2xl border border-white/10 bg-white/[0.035] px-4 text-sm text-white outline-none transition focus:border-[rgb(193,163,98)]/70"
              />
            </label>

            <label className="mt-4 block text-sm text-white/62">
              回放方式
              <select
                value={scene}
                onChange={(event) => setScene(event.target.value as Capsule['scene'])}
                className="mt-2 h-12 w-full rounded-2xl border border-white/10 bg-[#141010] px-4 text-sm text-white outline-none transition focus:border-[rgb(193,163,98)]/70"
              >
                <option value="Companion Garden">记忆花园</option>
                <option value="Emotional Guide">情感数字人</option>
              </select>
            </label>

            <label className="mt-4 block text-sm text-white/62">
              想保存的话
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="写给未来的自己，或者写给你想念的人。"
                className="mt-2 min-h-28 w-full resize-none rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3 text-sm leading-6 text-white outline-none transition focus:border-[rgb(193,163,98)]/70"
              />
            </label>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block rounded-2xl border border-dashed border-white/12 bg-white/[0.025] px-4 py-4 text-sm text-white/62">
                上传照片
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => setPhotoName(event.target.files?.[0]?.name ?? '')}
                  className="mt-3 block w-full text-xs text-white/38 file:mr-3 file:rounded-full file:border-0 file:bg-[rgb(193,163,98)] file:px-3 file:py-2 file:text-xs file:font-medium file:text-black"
                />
                {photoName && <p className="mt-2 truncate text-xs text-[rgb(193,163,98)]">{photoName}</p>}
              </label>
              <label className="block rounded-2xl border border-dashed border-white/12 bg-white/[0.025] px-4 py-4 text-sm text-white/62">
                上传语音
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(event) => setAudioName(event.target.files?.[0]?.name ?? '')}
                  className="mt-3 block w-full text-xs text-white/38 file:mr-3 file:rounded-full file:border-0 file:bg-[rgb(193,163,98)] file:px-3 file:py-2 file:text-xs file:font-medium file:text-black"
                />
                {audioName && <p className="mt-2 truncate text-xs text-[rgb(193,163,98)]">{audioName}</p>}
              </label>
            </div>

            <button type="submit" className="button mt-6 w-full">
              创建胶囊
            </button>
          </form>

          <div className="flex flex-col gap-5">
            <section className="rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl sm:p-6">
              <p className="text-xs tracking-[0.24em] text-[rgb(193,163,98)]/70">下次开启</p>
              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-medium tracking-[0.08em]">
                    {nextCapsule ? nextCapsule.title : '暂无等待开启的胶囊'}
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-white/55">
                    {nextCapsule
                      ? `它会在 ${formatDate(nextCapsule.openDate)} 通过${sceneLabel(nextCapsule.scene)}回来。`
                      : '创建一个未来日期的胶囊，让记忆在合适的时刻回来。'}
                  </p>
                </div>
                <div className="rounded-full border border-[rgb(193,163,98)]/45 px-4 py-2 text-sm text-[rgb(193,163,98)]">
                  {capsules.length} 个胶囊
                </div>
              </div>
            </section>

            <section className="grid gap-4">
              {capsules.map((capsule) => {
                const opened = isOpened(capsule.openDate)
                return (
                  <article
                    key={capsule.id}
                    className="rounded-[24px] border border-white/10 bg-black/28 p-5 backdrop-blur-xl transition hover:border-[rgb(193,163,98)]/55"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-[10px] tracking-[0.24em] text-white/34">
                          {opened ? '已开启' : '等待中'} / {sceneLabel(capsule.scene)}
                        </p>
                        <h3 className="mt-3 text-xl font-medium tracking-[0.08em] text-white">{capsule.title}</h3>
                      </div>
                      <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs text-white/54">
                        {formatDate(capsule.openDate)}
                      </span>
                    </div>
                    <p className="mt-4 text-sm leading-7 text-white/56">{capsule.note}</p>
                    <div className="mt-4 flex flex-wrap gap-2 text-xs text-white/38">
                      {capsule.photoName && <span className="rounded-full border border-white/10 px-3 py-1.5">照片：{capsule.photoName}</span>}
                      {capsule.audioName && <span className="rounded-full border border-white/10 px-3 py-1.5">语音：{capsule.audioName}</span>}
                      {!capsule.photoName && !capsule.audioName && <span className="rounded-full border border-white/10 px-3 py-1.5">文字胶囊</span>}
                    </div>
                  </article>
                )
              })}
            </section>
          </div>
        </section>
      </div>
    </main>
  )
}
