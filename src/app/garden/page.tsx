'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getGardenContext, useGardenStore } from '@/stores/gardenStore'
import { speakText, stopSpeech } from '@/services/tts'

const GardenScene = dynamic(() => import('@/components/garden/GardenScene'), {
  ssr: false,
  loading: () => <div className="grid h-full w-full place-items-center bg-[#f7dcae]" />,
})

type Mood = 'idle' | 'thinking' | 'speaking'
type WindowWithWebkitAudio = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error(`Failed to read file: ${file.name}`))
    reader.readAsDataURL(file)
  })
}

function encodeWav(samples: Float32Array, sampleRate: number) {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, samples.length * 2, true)

  let offset = 44
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i] ?? 0))
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
    offset += 2
  }

  return new Blob([buffer], { type: 'audio/wav' })
}

async function audioFileToWavDataUrl(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer()
  const AudioCtx = window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext
  if (!AudioCtx) throw new Error('AudioContext unavailable')
  const audioContext = new AudioCtx()
  const decoded = await audioContext.decodeAudioData(arrayBuffer.slice(0))
  await audioContext.close()

  const sampleRate = 24000
  const frameCount = Math.max(1, Math.ceil(decoded.duration * sampleRate))
  const offline = new OfflineAudioContext(1, frameCount, sampleRate)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start(0)
  const rendered = await offline.startRendering()
  const wav = encodeWav(rendered.getChannelData(0), sampleRate)
  return fileToDataUrl(new File([wav], 'voice-sample.wav', { type: 'audio/wav' }))
}

function readStreamLine(line: string) {
  if (!line.startsWith('data: ')) return ''
  const data = line.slice(6).trim()
  if (!data || data === '[DONE]') return ''
  try {
    return JSON.parse(data).choices?.[0]?.delta?.content ?? ''
  } catch {
    return ''
  }
}

function cleanGardenReply(text: string) {
  return text
    .replace(/[（(][^（）()]{0,80}[）)]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function PanelTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <p className="text-[10px] tracking-[0.18em] text-amber-950/35">{eyebrow}</p>
      <h2 className="mt-1 text-lg font-semibold tracking-wide text-[#392818]">{title}</h2>
    </div>
  )
}

const moodText: Record<Mood, string> = {
  idle: 'Idle',
  thinking: 'Thinking',
  speaking: 'Speaking',
}

export default function GardenPage() {
  const profile = useGardenStore((state) => state.profile)
  const messages = useGardenStore((state) => state.messages)
  const setProfile = useGardenStore((state) => state.setProfile)
  const setAvatarImage = useGardenStore((state) => state.setAvatarImage)
  const setVoiceSampleName = useGardenStore((state) => state.setVoiceSampleName)
  const setVoiceSampleAudio = useGardenStore((state) => state.setVoiceSampleAudio)
  const addMessage = useGardenStore((state) => state.addMessage)
  const clearMessages = useGardenStore((state) => state.clearMessages)

  const [input, setInput] = useState('')
  const [mood, setMood] = useState<Mood>('idle')
  const [liveReply, setLiveReply] = useState('')
  const [bubbleText, setBubbleText] = useState('')
  const [chatOpen, setChatOpen] = useState(true)
  const [profileOpen, setProfileOpen] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, liveReply])

  useEffect(() => () => {
    abortRef.current?.abort()
    stopSpeech()
  }, [])

  const visibleMessages = useMemo(() => messages.slice(-14), [messages])
  const hasClonedVoice = Boolean(profile.voiceSampleAudio)
  const companionSpeech = hasClonedVoice ? bubbleText : liveReply || bubbleText

  const resetGardenMemory = useCallback((notice?: string) => {
    abortRef.current?.abort()
    stopSpeech()
    clearMessages()
    setLiveReply('')
    setInput('')
    setMood('idle')
    setBubbleText(notice ?? '')
  }, [clearMessages])

  const updateProfileAndReset = useCallback((patch: Parameters<typeof setProfile>[0], notice = 'The character has been updated. Previous dialogue has been cleared.') => {
    setProfile(patch)
    resetGardenMemory(notice)
  }, [resetGardenMemory, setProfile])

  const handleAvatarUpload = useCallback(async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setBubbleText('Please upload an image file.')
      return
    }
    setAvatarBusy(true)
    try {
      const dataUrl = await fileToDataUrl(file)
      setAvatarImage(dataUrl)
      updateProfileAndReset({ appearance: 'Animal Crossing inspired character customized from the uploaded photo.' }, 'The photo has been saved. Previous dialogue has been cleared.')
    } finally {
      setAvatarBusy(false)
    }
  }, [setAvatarImage, updateProfileAndReset])

  const handleVoiceUpload = useCallback(async (file?: File) => {
    if (!file) return
    setVoiceSampleName(file.name)
    try {
      const wavDataUrl = await audioFileToWavDataUrl(file)
      setVoiceSampleAudio(wavDataUrl)
      resetGardenMemory('The cloned voice is ready. Previous dialogue has been cleared.')
    } catch {
      setVoiceSampleName(undefined)
      setVoiceSampleAudio(undefined)
      setBubbleText('This audio file cannot be parsed. Please use a wav, mp3, or m4a file.')
    }
  }, [resetGardenMemory, setVoiceSampleAudio, setVoiceSampleName])

  const sendMessage = useCallback(async (text: string) => {
    const prompt = text.trim()
    if (!prompt || mood === 'thinking' || mood === 'speaking') return

    abortRef.current?.abort()
    abortRef.current = new AbortController()
    setInput('')
    setLiveReply('')
    setBubbleText('')
    setMood('thinking')
    addMessage({ role: 'user', text: prompt })

    try {
      const context = getGardenContext()
      const res = await fetch('/api/garden/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          profile: context.profile,
          history: context.messages.map((message) => ({
            role: message.role === 'companion' ? 'assistant' : 'user',
            content: message.text,
          })),
        }),
        signal: abortRef.current.signal,
      })

      if (!res.ok || !res.body) throw new Error(`garden chat ${res.status}`)

      setMood('speaking')
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let reply = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const delta = readStreamLine(line)
          if (!delta) continue
          reply += delta
          if (!hasClonedVoice) setLiveReply(reply)
        }
      }

      const finalReply = cleanGardenReply(reply) || 'I am here. Take your time.'
      setLiveReply('')
      setBubbleText('')
      addMessage({ role: 'companion', text: finalReply })

      void speakText(
        finalReply,
        () => {
          setMood('speaking')
          setBubbleText(finalReply)
        },
        () => {
          setBubbleText((current) => current || finalReply)
          setMood('idle')
        },
        'zh',
        profile.voiceSampleAudio,
      )
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      const fallback = 'The connection is slow, but I am still here. You can say it again.'
      addMessage({ role: 'companion', text: fallback })
      setLiveReply('')
      setBubbleText(fallback)
      setMood('idle')
    }
  }, [addMessage, mood, profile.voiceSampleAudio])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void sendMessage(input)
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#f7dcae] text-[#382514]">
      <div className="absolute inset-0">
        <GardenScene
          profile={profile}
          mood={mood}
          speechText={companionSpeech}
          onCompanionClick={() => {
            setBubbleText('He waves gently at you.')
            void sendMessage('Say hello to me.')
          }}
        />
      </div>

      <header className="pointer-events-none absolute left-0 right-0 top-0 z-30 flex items-start justify-between px-7 py-6">
        <div>
          <p className="text-[10px] tracking-[0.22em] text-amber-950/35">Companion Garden</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-wide text-[#3e2b19] drop-shadow-[0_1px_0_rgba(255,255,255,0.45)]">
            Memory Garden
          </h1>
        </div>
        <Link href="/studio" className="button pointer-events-auto h-12 tracking-[0.08em]">
          Back
        </Link>
      </header>

      <section className="pointer-events-none absolute left-7 top-24 z-20">
        <button type="button" onClick={() => setProfileOpen(true)} className="button pointer-events-auto">
          Character Setup
        </button>
      </section>

      <section className="pointer-events-none absolute right-7 top-24 z-20 flex flex-col items-end gap-3">
        <button type="button" onClick={() => setChatOpen((value) => !value)} className="button pointer-events-auto">
          Chat
        </button>
        {chatOpen && (
          <div className="pointer-events-auto flex max-h-[62vh] w-[360px] flex-col overflow-hidden rounded-[24px] border border-white/55 bg-[#fff8e8]/86 shadow-[0_18px_50px_rgba(101,68,32,0.18)] backdrop-blur-xl">
            <div className="flex items-start justify-between border-b border-amber-950/10 px-5 py-4">
              <PanelTitle eyebrow="Chat Box" title="Talk With Him" />
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => resetGardenMemory('The conversation has been cleared.')} className="text-xs text-amber-950/55 hover:text-amber-950">
                  Clear
                </button>
                <button type="button" onClick={() => setChatOpen(false)} className="text-xs text-amber-950/55 hover:text-amber-950">
                  Close
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {visibleMessages.length === 0 && !liveReply && (
                <div className="rounded-xl border border-amber-950/10 bg-white/45 px-4 py-5 text-sm leading-relaxed text-amber-950/50">
                  Say something to him first.
                </div>
              )}
              {visibleMessages.map((message) => (
                <div key={message.id} className={message.role === 'user' ? 'text-right' : 'text-left'}>
                  <div className={message.role === 'user'
                    ? 'inline-block max-w-[86%] rounded-2xl bg-[#3f76a5] px-4 py-3 text-sm leading-relaxed text-white shadow-sm'
                    : 'inline-block max-w-[86%] rounded-2xl bg-white/72 px-4 py-3 text-sm leading-relaxed text-amber-950/78 shadow-sm'}>
                    {message.text}
                  </div>
                </div>
              ))}
              {liveReply && (
                <div className="text-left">
                  <div className="inline-block max-w-[86%] rounded-2xl bg-white/72 px-4 py-3 text-sm leading-relaxed text-amber-950/78 shadow-sm">
                    {liveReply}
                    <span className="ml-0.5 inline-block h-3 w-0.5 animate-pulse bg-amber-950/45" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>
        )}
      </section>

      <div className="pointer-events-none absolute bottom-7 left-0 right-0 z-20 px-4">
        <form onSubmit={submit} className="pointer-events-auto mx-auto w-full max-w-xl">
          <div className="flex items-center gap-2 rounded-2xl border border-amber-800/18 bg-[#fff8e8]/78 px-3 py-2 shadow-[0_16px_42px_rgba(101,68,32,0.16)] backdrop-blur-xl">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={mood === 'thinking'}
              placeholder="Talk to him..."
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-amber-950/82 outline-none placeholder:text-amber-950/32 disabled:cursor-not-allowed disabled:opacity-45"
            />
            <button type="submit" disabled={!input.trim() || mood === 'thinking'} className="button h-10 w-10 px-0 text-xl" aria-label="Send">
              ↑
            </button>
          </div>
          <div className="mt-2 text-center text-[10px] tracking-[0.12em] text-amber-950/35">{moodText[mood]}</div>
        </form>
      </div>

      {profileOpen && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-amber-950/18 px-4 backdrop-blur-sm">
          <div className="w-full max-w-[760px] overflow-hidden rounded-[26px] border border-white/60 bg-[#fff8e8]/94 shadow-[0_24px_80px_rgba(101,68,32,0.24)]">
            <div className="flex items-start justify-between border-b border-amber-950/10 px-6 py-5">
              <PanelTitle eyebrow="Character Setup" title="Character Profile" />
              <button type="button" onClick={() => setProfileOpen(false)} className="text-xs text-amber-950/55">
                Close
              </button>
            </div>
            <div className="grid max-h-[74vh] gap-5 overflow-y-auto px-6 py-5 md:grid-cols-[240px_minmax(0,1fr)]">
              <aside className="space-y-4">
                <div className="overflow-hidden rounded-2xl border border-amber-950/10 bg-white/55 p-4">
                  <div className="mx-auto grid h-40 w-40 place-items-center overflow-hidden rounded-full border border-amber-950/10 bg-[#f4dfbd] shadow-inner">
                    {profile.avatarImage ? <img src={profile.avatarImage} alt="His photo" className="h-full w-full object-cover" /> : <div className="text-center text-xs leading-relaxed text-amber-950/45">After upload, the photo will be used as character reference.</div>}
                  </div>
                  <div className="mt-4 grid gap-2">
                    <label className="button cursor-pointer tracking-[0.06em]">
                      {avatarBusy ? 'Uploading...' : 'Upload His Photo'}
                      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { void handleAvatarUpload(event.target.files?.[0]); event.currentTarget.value = '' }} />
                    </label>
                    <label className="button cursor-pointer tracking-[0.06em]">
                      Upload Voice Sample
                      <input type="file" accept="audio/*" className="hidden" onChange={(event) => { handleVoiceUpload(event.target.files?.[0]); event.currentTarget.value = '' }} />
                    </label>
                  </div>
                  <p className="mt-3 rounded-xl border border-amber-950/10 bg-white/45 px-3 py-2 text-xs leading-relaxed text-amber-950/55">
                    {profile.voiceSampleName ? `Voice sample: ${profile.voiceSampleName}` : 'No voice sample uploaded yet.'}
                  </p>
                </div>
              </aside>

              <section className="space-y-4">
                <label className="block">
                  <span className="text-xs font-semibold tracking-[0.12em] text-amber-950/55">His Name</span>
                  <input value={profile.name} onChange={(event) => updateProfileAndReset({ name: event.target.value })} className="mt-2 h-11 w-full rounded-xl border border-amber-950/10 bg-white/65 px-3 text-sm outline-none focus:border-amber-700/35" />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold tracking-[0.12em] text-amber-950/55">His Life Story</span>
                  <textarea value={profile.lifeStory} onChange={(event) => updateProfileAndReset({ lifeStory: event.target.value })} className="mt-2 min-h-28 w-full resize-none rounded-xl border border-amber-950/10 bg-white/65 px-3 py-2 text-sm leading-relaxed outline-none focus:border-amber-700/35" />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold tracking-[0.12em] text-amber-950/55">Things He Likes / Does</span>
                  <textarea value={profile.favoriteThings} onChange={(event) => updateProfileAndReset({ favoriteThings: event.target.value })} className="mt-2 min-h-24 w-full resize-none rounded-xl border border-amber-950/10 bg-white/65 px-3 py-2 text-sm leading-relaxed outline-none focus:border-amber-700/35" />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold tracking-[0.12em] text-amber-950/55">His Personality</span>
                  <textarea value={profile.personality} onChange={(event) => updateProfileAndReset({ personality: event.target.value })} className="mt-2 min-h-20 w-full resize-none rounded-xl border border-amber-950/10 bg-white/65 px-3 py-2 text-sm leading-relaxed outline-none focus:border-amber-700/35" />
                </label>
              </section>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
