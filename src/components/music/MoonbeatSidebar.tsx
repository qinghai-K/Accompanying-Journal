'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { speakText, stopSpeech } from '@/services/tts'

interface Track {
  id?: string
  encryptedId?: string
  originalId?: string
  title: string
  artist: string
  duration: number
  cue?: string
  coverUrl?: string
  audioUrl?: string
}

interface Playlist {
  id: string
  name: string
  trackCount?: number
}

interface NetEaseProfile {
  userId?: string
  nickname?: string
  avatarUrl?: string
}

interface LyricLine {
  time: number
  text: string
}

interface Message {
  id: number
  role: 'moonbeat' | 'user'
  text: string
  time: string
}

interface MoonbeatResponse {
  reply: string
  track: Track
}

interface NetEaseSession {
  accessToken?: string
  refreshToken?: string
  expireTime?: number
  cookie?: string
  provider?: string
}

interface CliStatus {
  installed: boolean
  configured: boolean
  mpvInstalled: boolean
  playable: boolean
  message: string
}

type Page = 'chat' | 'settings' | 'mine' | 'search' | 'queue'
type ServerState = 'connected' | 'offline' | 'needs-config'

const fallbackTracks: Track[] = [
  { id: 'local-if', title: 'If', artist: 'Bread', duration: 194, cue: 'Acoustic guitar and late-night air.' },
  { id: 'local-fade', title: 'Fade Into You', artist: 'Mazzy Star', duration: 296, cue: 'Soft reverb and slower moonlight.' },
  { id: 'local-wicked', title: 'Wicked Game', artist: 'Chris Isaak', duration: 289, cue: 'A slow desert glow.' },
]

const fallbackLyrics: LyricLine[] = [
  { time: 0, text: 'Moonbeat is waiting for the first line.' },
  { time: 8, text: 'After NetEase connects, lyrics will follow the song.' },
  { time: 18, text: 'Arrange the play order first, then let it run.' },
]

const openingMessages: Message[] = [
  {
    id: 1,
    role: 'moonbeat',
    time: '21:02',
    text: 'Moonbeat is live. I will only talk back when you talk to me.',
  },
]

function formatTime(total: number) {
  const minutes = Math.floor(total / 60)
  const seconds = Math.floor(total % 60).toString().padStart(2, '0')
  return `${minutes}:${seconds}`
}

function trackKey(track: Track) {
  return track.id ?? `${track.title}-${track.artist}`
}

function PixelBars({ active }: { active: boolean }) {
  const bars = useMemo(() => Array.from({ length: 48 }, (_, index) => {
    const seed = Math.sin((index + 2) * 7.27) * 10000
    return 18 + (seed - Math.floor(seed)) * 76
  }), [])

  return (
    <div className="flex h-10 items-end gap-[3px] overflow-hidden px-4">
      {bars.map((height, index) => (
        <span
          key={index}
          className="w-[3px] rounded-t-sm bg-white/70"
          style={{
            height: `${height}%`,
            opacity: active ? 0.82 : 0.28,
            animationName: active ? 'moonbeatBars' : undefined,
            animationDuration: active ? `${0.9 + (index % 7) * 0.09}s` : undefined,
            animationTimingFunction: active ? 'ease-in-out' : undefined,
            animationIterationCount: active ? 'infinite' : undefined,
            animationDirection: active ? 'alternate' : undefined,
            animationDelay: active ? `${index * 0.025}s` : undefined,
          }}
        />
      ))}
    </div>
  )
}

function MiniEqualizer({ active }: { active: boolean }) {
  return (
    <div className="flex h-7 w-8 items-end gap-1 text-emerald-300">
      {[0.45, 0.9, 0.62, 0.28].map((height, index) => (
        <span
          key={index}
          className="w-1 bg-current"
          style={{
            height: `${height * 100}%`,
            animationName: active ? 'moonbeatBars' : undefined,
            animationDuration: active ? `${0.75 + index * 0.12}s` : undefined,
            animationTimingFunction: active ? 'ease-in-out' : undefined,
            animationIterationCount: active ? 'infinite' : undefined,
            animationDirection: active ? 'alternate' : undefined,
          }}
        />
      ))}
    </div>
  )
}

function Waveform({ active }: { active: boolean }) {
  const bars = useMemo(() => Array.from({ length: 36 }, (_, index) => {
    const seed = Math.sin((index + 5) * 13.13) * 10000
    return 18 + (seed - Math.floor(seed)) * 74
  }), [])

  return (
    <div className="flex h-8 flex-1 items-center gap-[3px] overflow-hidden">
      {bars.map((height, index) => (
        <span
          key={index}
          className="w-[3px] rounded-full bg-white/80"
          style={{
            height: `${height}%`,
            opacity: active ? 0.86 : 0.34,
            animationName: active ? 'moonbeatBars' : undefined,
            animationDuration: active ? `${0.6 + (index % 9) * 0.045}s` : undefined,
            animationTimingFunction: active ? 'ease-in-out' : undefined,
            animationIterationCount: active ? 'infinite' : undefined,
            animationDirection: active ? 'alternate' : undefined,
          }}
        />
      ))}
    </div>
  )
}

function NavButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="button button-xs flex-1 font-mono uppercase tracking-[0.08em]"
    >
      {label}
    </button>
  )
}

function PlayerButton({
  label,
  children,
  onClick,
  primary,
}: {
  label: string
  children: React.ReactNode
  onClick: () => void
  primary?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={[
        'grid place-items-center rounded-full transition-all active:scale-95',
        primary
          ? 'h-9 w-9 border border-emerald-300/55 bg-emerald-300 text-black shadow-[0_0_20px_rgba(52,211,153,0.25)]'
          : 'h-8 w-8 border border-white/12 bg-black/25 text-white/64 hover:border-white/25 hover:text-white',
      ].join(' ')}
    >
      <span className="text-[15px] leading-none">{children}</span>
    </button>
  )
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9v6h4l5 4V5L8 9H4Z" />
      <path d="M16 9.5c.7.7 1 1.5 1 2.5s-.3 1.8-1 2.5" />
      <path d="M18.5 7c1.3 1.3 2 3 2 5s-.7 3.7-2 5" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M8 5v14l11-7-11-7Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M7 5h4v14H7V5Zm6 0h4v14h-4V5Z" />
    </svg>
  )
}

function PrevIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M6 5h2v14H6V5Zm3 7 9-7v14l-9-7Z" />
    </svg>
  )
}

function NextIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M16 5h2v14h-2V5ZM6 5l9 7-9 7V5Z" />
    </svg>
  )
}

function ArrowUpIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </svg>
  )
}

function TrackRow({
  track,
  active,
  actionLabel,
  onAction,
  onSelect,
}: {
  track: Track
  active?: boolean
  actionLabel: string
  onAction: () => void
  onSelect?: () => void
}) {
  return (
    <div className={['flex items-center gap-3 border-b border-white/[0.06] py-3', active ? 'text-emerald-100' : 'text-white/72'].join(' ')}>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
        <span className="block truncate font-mono text-sm">{track.title}</span>
        <span className="block truncate font-mono text-[11px] text-white/36">{track.artist}</span>
      </button>
      <button
        type="button"
        onClick={onAction}
        className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white/52 transition-colors hover:border-emerald-300/40 hover:text-emerald-100"
      >
        {actionLabel}
      </button>
    </div>
  )
}

async function readJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' })
  const data = await res.json()
  if (!res.ok) throw data
  return data as T
}

export default function MoonbeatSidebar() {
  const [open, setOpen] = useState(false)
  const [volumeOpen, setVolumeOpen] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [queue, setQueue] = useState<Track[]>(fallbackTracks)
  const [queueIndex, setQueueIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [volume, setVolume] = useState(72)
  const [messages, setMessages] = useState<Message[]>(openingMessages)
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [serverState, setServerState] = useState<ServerState>('connected')
  const [page, setPage] = useState<Page>('chat')
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [profile, setProfile] = useState<NetEaseProfile | null>(null)
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([])
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null)
  const [playlistLoading, setPlaylistLoading] = useState(false)
  const [playlistError, setPlaylistError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [searchResults, setSearchResults] = useState<Track[]>([])
  const [lyrics, setLyrics] = useState<LyricLine[]>(fallbackLyrics)
  const [loginUrl, setLoginUrl] = useState('')
  const [qrImage, setQrImage] = useState('')
  const [qrKey, setQrKey] = useState('')
  const [qrStatus, setQrStatus] = useState('')
  const [notice, setNotice] = useState('')
  const [neteaseSession, setNeteaseSession] = useState<NetEaseSession | null>(null)
  const [cliStatus, setCliStatus] = useState<CliStatus | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const nextId = useRef(2)

  const track = queue[queueIndex] ?? fallbackTracks[0]
  const currentSeconds = Math.min(track.duration, progress)
  const currentLyric = [...lyrics].reverse().find((line) => currentSeconds >= line.time) ?? lyrics[0]

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('moonbeat-pwa-state')
      if (!raw) return
      const saved = JSON.parse(raw) as { queue?: Track[]; queueIndex?: number; volume?: number }
      if (Array.isArray(saved.queue) && saved.queue.length) setQueue(saved.queue)
      if (typeof saved.queueIndex === 'number') setQueueIndex(Math.max(0, saved.queueIndex))
      if (typeof saved.volume === 'number') setVolume(saved.volume)
      const sessionRaw = window.localStorage.getItem('moonbeat-netease-session')
      if (sessionRaw) {
        const session = JSON.parse(sessionRaw) as NetEaseSession
        if (session.cookie && !session.cookie.includes('MUSIC_U=')) {
          window.localStorage.removeItem('moonbeat-netease-session')
          return
        }
        if (session.accessToken || session.cookie) setNeteaseSession(session)
      }
    } catch {
      // Section
    }
  }, [])

  useEffect(() => {
    window.localStorage.setItem('moonbeat-pwa-state', JSON.stringify({ queue, queueIndex, volume }))
  }, [queue, queueIndex, volume])

  useEffect(() => {
    const audio = audioRef.current
    if (audio) audio.volume = volume / 100
  }, [volume])

  const refreshCliStatus = async () => {
    try {
      const data = await readJson<{ data?: CliStatus }>('/api/netease/cli/status')
      setCliStatus(data.data ?? null)
      return data.data ?? null
    } catch {
      setCliStatus(null)
      return null
    }
  }

  useEffect(() => {
    void refreshCliStatus()
  }, [])

  const callCli = async (action: string, payload: Record<string, unknown> = {}) => {
    const res = await fetch('/api/netease/cli/control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw data
    return data
  }

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (!track.audioUrl) {
      audio.removeAttribute('src')
      audio.load()
      return
    }
    if (audio.src !== track.audioUrl) {
      audio.src = track.audioUrl
      audio.load()
    }
    if (playing) {
      audio.play().catch(() => setNotice('Press play once to allow browser audio.'))
    } else {
      audio.pause()
    }
  }, [playing, track.audioUrl])

  useEffect(() => {
    if (!track.id || track.id.startsWith('local-')) {
      setLyrics(fallbackLyrics)
      return
    }
    readJson<{ data?: { lines?: LyricLine[] } }>(withToken(`/api/netease/lyrics?songId=${encodeURIComponent(track.id)}`))
      .then((data) => setLyrics(data.data?.lines?.length ? data.data.lines : fallbackLyrics))
      .catch(() => setLyrics(fallbackLyrics))
  }, [track.id, neteaseSession?.accessToken, neteaseSession?.cookie])

  useEffect(() => {
    if (!playing || track.audioUrl) return
    const timer = window.setInterval(() => {
      setProgress((value) => {
        if (value + 1 >= track.duration) {
          playNext()
          return 0
        }
        return value + 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [playing, track.audioUrl, track.duration, queueIndex, queue.length])

  useEffect(() => {
    if (!qrKey || page !== 'settings') return
    const timer = window.setInterval(() => {
      readJson<{ provider?: string; data?: { status?: string; message?: string; accessToken?: string; refreshToken?: string; expireTime?: number; cookie?: string } }>(`/api/netease/login-qr/status?qrKey=${encodeURIComponent(qrKey)}`)
        .then((data) => {
          const payload = data.data
          const statusText = payload?.message ? `${payload.status ?? ''} ${payload.message}` : payload?.status ?? 'waiting'
          setQrStatus(statusText)
          const loginSucceeded = payload?.status === '803'
          const hasAccessToken = loginSucceeded && payload?.accessToken && payload.accessToken !== 'null'
          const hasCookie = loginSucceeded && payload?.cookie && payload.cookie !== 'null'
          if (hasAccessToken || hasCookie) {
            const session = {
              accessToken: payload.accessToken,
              refreshToken: payload.refreshToken,
              expireTime: payload.expireTime,
              cookie: payload.cookie,
              provider: data.provider,
            }
            setNeteaseSession(session)
            window.localStorage.setItem('moonbeat-netease-session', JSON.stringify(session))
            setNotice('NetEase login succeeded. My, Search and Order will use this account.')
            setQrStatus('803 login succeeded')
            setPage('mine')
            window.setTimeout(() => {
              void loadProfile()
              void loadPlaylists()
            }, 0)
            window.clearInterval(timer)
          }
        })
        .catch(() => setQrStatus('not configured'))
    }, 2500)
    return () => window.clearInterval(timer)
  }, [qrKey, page])

  useEffect(() => {
    if (page !== 'mine' || !neteaseSession) return
    void loadProfile()
    if (!playlists.length) void loadPlaylists()
  }, [page, neteaseSession?.accessToken, neteaseSession?.cookie])

  const addMessage = (text: string, role: Message['role'] = 'moonbeat') => {
    setMessages((items) => [...items, { id: nextId.current++, role, time: 'now', text }])
  }

  const withToken = (path: string) => {
    if (!neteaseSession?.accessToken && !neteaseSession?.cookie) return path
    const separator = path.includes('?') ? '&' : '?'
    const params = new URLSearchParams()
    if (neteaseSession.accessToken) params.set('accessToken', neteaseSession.accessToken)
    if (neteaseSession.cookie) params.set('cookie', neteaseSession.cookie)
    return `${path}${separator}${params.toString()}`
  }

  const resolvePlayableTrack = async (item: Track): Promise<Track> => {
    if (!item.id || item.audioUrl || item.id.startsWith('local-')) return item
    try {
      const data = await readJson<{ data?: { audioUrl?: string } }>(withToken(`/api/netease/song-url?songId=${encodeURIComponent(item.id)}`))
      return { ...item, audioUrl: data.data?.audioUrl }
    } catch {
      return item
    }
  }

  const setCurrentTrack = async (index: number, shouldPlay = true, sourceQueue = queue) => {
    if (!sourceQueue.length) return
    const bounded = Math.max(0, Math.min(index, sourceQueue.length - 1))
    const playable = await resolvePlayableTrack(sourceQueue[bounded])
    const nextQueue = sourceQueue.map((item, itemIndex) => itemIndex === bounded ? playable : item)
    setQueue(nextQueue)
    const changedTrack = bounded !== queueIndex || trackKey(playable) !== trackKey(track)
    setQueueIndex(bounded)
    if (changedTrack) setProgress(0)
    setPlaying(shouldPlay)
    if (shouldPlay && changedTrack) {
      const status = cliStatus ?? await refreshCliStatus()
      if (status?.playable && !playable.id?.startsWith('local-')) {
        try {
          await callCli('play', { track: playable })
          setNotice(`Playing ${playable.title} through ncm-cli`)
        } catch {
          setNotice('ncm-cli playback failed; falling back to browser audio if a stream URL exists.')
        }
      } else if (!playable.audioUrl) {
        setNotice(status?.message ?? 'Browser audio needs a playable stream URL.')
      }
    }
  }

  const addToQueue = async (item: Track, playNow = false) => {
    const playable = await resolvePlayableTrack(item)
    if (playNow) {
      const existsAt = queue.findIndex((trackItem) => trackKey(trackItem) === trackKey(playable))
      const nextItems = existsAt >= 0 ? queue.map((trackItem, itemIndex) => itemIndex === existsAt ? playable : trackItem) : [...queue, playable]
      const nextIndex = existsAt >= 0 ? existsAt : nextItems.length - 1
      setNotice(`${playable.title} added to play order`)
      await setCurrentTrack(nextIndex, true, nextItems)
      return
    }
    setQueue((items) => {
      const exists = items.some((trackItem) => trackKey(trackItem) === trackKey(playable))
      return exists ? items : [...items, playable]
    })
    setNotice(`${playable.title} added to play order`)
  }

  const playNext = () => {
    if (queue.length) void setCurrentTrack((queueIndex + 1) % queue.length)
  }

  const playPrev = () => {
    if (queue.length) void setCurrentTrack((queueIndex - 1 + queue.length) % queue.length)
  }

  const togglePlayback = async () => {
    const nextPlaying = !playing
    setPlaying(nextPlaying)
    const audio = audioRef.current
    if (!nextPlaying) audio?.pause()
    const status = cliStatus ?? await refreshCliStatus()
    if (!status?.playable) {
      if (!track.audioUrl) setNotice(status?.message ?? 'ncm-cli is not ready for local playback.')
      return
    }
    try {
      await callCli(nextPlaying ? 'resume' : 'pause')
    } catch {
      if (nextPlaying) {
        if (audio?.src) void audio.play()
      } else {
        setNotice('Pause command did not reach ncm-cli, browser audio has been paused.')
      }
    }
  }

  const setCliVolume = async (nextVolume: number) => {
    setVolume(nextVolume)
    if (!cliStatus?.playable) return
    try {
      await callCli('volume', { value: nextVolume })
    } catch {
      // Section
    }
  }

  const loadLogin = async () => {
    try {
      const data = await readJson<{ data?: { loginUrl?: string } }>('/api/netease/login')
      setLoginUrl(data.data?.loginUrl ?? '')
      setServerState('connected')
      setNotice(data.data?.loginUrl ? 'Login link ready' : 'Login endpoint returned no link')
    } catch {
      setServerState('needs-config')
      setNotice('NetEase login needs app config')
    }
  }

  const loadQr = async () => {
    try {
      const data = await readJson<{ data?: { qrKey?: string; qrImage?: string; qrUrl?: string } }>('/api/netease/login-qr')
      setQrKey(data.data?.qrKey ?? '')
      setQrImage(data.data?.qrImage ?? data.data?.qrUrl ?? '')
      setQrStatus('waiting')
      setServerState('connected')
      setNotice('QR code ready. Scan it in NetEase Cloud Music.')
    } catch {
      setServerState('needs-config')
      setNotice('QR login needs NetEase app id and secret')
    }
  }

  const loadCliStatus = async () => {
    const status = await refreshCliStatus()
    setNotice(status?.message ?? 'Unable to inspect ncm-cli status')
  }

  const loadProfile = async () => {
    if (!neteaseSession?.cookie) return
    try {
      const data = await readJson<{ data?: NetEaseProfile }>(withToken('/api/netease/profile'))
      setProfile(data.data ?? null)
    } catch {
      setProfile(null)
    }
  }

  const loadPlaylists = async () => {
    setSelectedPlaylist(null)
    setPlaylistTracks([])
    setPlaylistError('')
    setNotice('Loading your playlists...')
    try {
      const data = await readJson<{ data?: Playlist[] }>(withToken('/api/netease/playlists?limit=30'))
      setPlaylists(data.data ?? [])
      setServerState('connected')
      setNotice((data.data?.length ?? 0) ? 'Playlists loaded' : 'No playlists returned')
    } catch {
      setServerState('needs-config')
      setNotice('NetEase account config is required before loading playlists')
    }
  }

  const loadPlaylistTracks = async (playlist: Playlist) => {
    setSelectedPlaylist(playlist)
    setPlaylistTracks([])
    setPlaylistError('')
    setPlaylistLoading(true)
    setNotice(`Loading ${playlist.name}...`)
    try {
      const data = await readJson<{ data?: Track[] }>(withToken(`/api/netease/playlist-tracks?playlistId=${encodeURIComponent(playlist.id)}&limit=50`))
      setPlaylistTracks(data.data ?? [])
      setNotice((data.data?.length ?? 0) ? 'Tracks loaded' : 'No tracks returned')
    } catch {
      setPlaylistError('Unable to load this playlist. Try refreshing login or choose another playlist.')
      setNotice('Unable to load this playlist')
    } finally {
      setPlaylistLoading(false)
    }
  }

  const searchSongs = async (event?: FormEvent) => {
    event?.preventDefault()
    const keyword = searchTerm.trim()
    if (!keyword) return
    setNotice('Searching NetEase...')
    try {
      const data = await readJson<{ data?: { songs?: Track[] } }>(withToken(`/api/netease/search?keyword=${encodeURIComponent(keyword)}&limit=20`))
      setSearchResults(data.data?.songs ?? [])
      setServerState('connected')
      setNotice((data.data?.songs?.length ?? 0) ? 'Search results ready' : 'No songs found')
    } catch {
      setServerState('needs-config')
      setSearchResults([])
      setNotice('NetEase search needs app credentials and access token')
    }
  }

  const speakDj = (text: string) => {
    speakText(text, () => setSpeaking(true), () => setSpeaking(false), 'zh')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const prompt = input.trim()
    if (!prompt || thinking) return
    setInput('')
    setThinking(true)
    addMessage(prompt, 'user')

    try {
      const res = await fetch('/api/moonbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, currentTrack: track, localTime: new Date().toISOString() }),
      })
      if (!res.ok) throw new Error(`Moonbeat server ${res.status}`)
      const data = await res.json() as MoonbeatResponse
      await addToQueue(data.track, true)
      const replyText = data.reply
      setServerState('connected')
      addMessage(replyText)
      speakDj(replyText)
    } catch {
      const replyText = 'Local mode is enabled. Once NetEase credentials are ready, you can search or add songs.'
      setServerState('offline')
      addMessage(replyText)
      speakDj(replyText)
    } finally {
      setThinking(false)
    }
  }

  const openPage = (nextPage: Page) => {
    setPage(nextPage)
    setNotice('')
    if (nextPage === 'mine') {
      void loadProfile()
      if (!playlists.length) void loadPlaylists()
    }
  }

  return (
    <>
      <audio ref={audioRef} onTimeUpdate={(event) => setProgress(event.currentTarget.currentTime)} onEnded={playNext} />
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex h-10 items-center gap-2 rounded-2xl border border-emerald-300/20 bg-black/55 px-4 text-[11px] font-mono uppercase tracking-[0.18em] text-emerald-100/70 shadow-[0_0_30px_rgba(16,185,129,0.12)] backdrop-blur-xl transition-all duration-200 hover:border-emerald-300/45 hover:bg-emerald-950/35 hover:text-emerald-50"
        >
          <MiniEqualizer active={playing} />
          Moonbeat
        </button>
      )}
      {open && (
    <section className="fixed bottom-28 right-6 top-20 z-40 w-[410px] overflow-hidden rounded-[26px] border border-white/10 bg-[#08080c]/90 text-white shadow-[0_0_70px_rgba(80,64,170,0.32)] backdrop-blur-2xl">
      <div className="pointer-events-none absolute inset-0 opacity-35 [background-image:radial-gradient(rgba(255,255,255,0.18)_1px,transparent_1px)] [background-size:14px_14px]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_95%_45%,rgba(92,66,180,0.24),transparent_38%),radial-gradient(ellipse_at_10%_82%,rgba(16,185,129,0.14),transparent_30%)]" />

      <div className="relative flex h-full flex-col">
        <header className="flex items-center justify-between border-b border-white/10 bg-white/[0.035] px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="grid h-8 w-8 place-items-center rounded-full border border-emerald-300/35 bg-emerald-400/10 text-sm shadow-[0_0_18px_rgba(52,211,153,0.25)]">M</div>
            <div>
              <h2 className="font-mono text-lg tracking-[0.16em] text-white/85">Moonbeat</h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-[10px] font-mono text-emerald-300/80">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.9)]" />
                {thinking ? 'Thinking...' : speaking ? 'Speaking...' : playing ? 'Playing...' : 'Listening...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeech()
              setSpeaking(false)
              setOpen(false)
            }}
            className="button button-xs font-mono uppercase tracking-[0.14em]"
          >
            Hide
          </button>
        </header>

        <div className="border-b border-white/10 bg-black/30 pt-2">
          <PixelBars active={playing} />
          <div className="px-5">
            <div className="-mt-1 rounded-t-[18px] bg-white px-4 pb-2.5 pt-2.5 text-black">
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-black/38">{track.title} - {track.artist}</p>
              <div className="mt-1.5 h-8 overflow-hidden">
                <p className="animate-[moonbeatLyric_8s_linear_infinite] text-base font-semibold leading-tight tracking-normal">
                  {currentLyric?.text ?? 'Lyrics will scroll here.'}
                </p>
              </div>
              <div className="mt-2.5 flex items-center gap-3">
                <PlayerButton label={playing ? 'Pause' : 'Play'} onClick={togglePlayback} primary>{playing ? <PauseIcon /> : <PlayIcon />}</PlayerButton>
                <div className="h-1 flex-1 rounded-full bg-black/12">
                  <div className="h-full rounded-full bg-black" style={{ width: `${(currentSeconds / track.duration) * 100}%` }} />
                </div>
                <span className="w-20 text-right text-[11px] text-black/55">{formatTime(currentSeconds)} / {formatTime(track.duration)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 px-5 py-2.5">
            <MiniEqualizer active={playing} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-sm text-white/80">{track.title}</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/32">{track.audioUrl ? 'netease stream' : 'preview timing'}</p>
            </div>
            <div className="group relative flex items-center gap-1.5">
              <PlayerButton label="Previous" onClick={playPrev}><PrevIcon /></PlayerButton>
              <PlayerButton label={playing ? 'Pause' : 'Play'} onClick={togglePlayback} primary>{playing ? <PauseIcon /> : <PlayIcon />}</PlayerButton>
              <PlayerButton label="Next" onClick={playNext}><NextIcon /></PlayerButton>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setVolumeOpen((value) => !value)}
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/12 bg-black/25 text-[13px] text-white/64 transition-colors hover:border-white/25 hover:text-white"
                  aria-label="Volume"
                  title="Volume"
                >
                  <SpeakerIcon />
                </button>
                {volumeOpen && (
                  <div className="absolute bottom-10 left-1/2 flex h-28 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-white/12 bg-black/85 shadow-[0_0_22px_rgba(0,0,0,0.35)] backdrop-blur-xl">
                    <input
                      aria-label="Volume"
                      title="Volume"
                      type="range"
                      min="0"
                      max="100"
                      value={volume}
                      onChange={(event) => setCliVolume(Number(event.target.value))}
                      className="h-20 w-1 accent-emerald-300 [writing-mode:vertical-lr]"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-b border-white/10 bg-black/48 px-5 py-2.5">
          <span className="font-mono text-sm tracking-[0.12em] text-white/70">Moonbeat</span>
          <span className="font-mono text-xs uppercase tracking-[0.18em] text-emerald-300/70">
            {serverState === 'needs-config' ? 'Config' : serverState === 'connected' ? 'Live' : 'Local'}
          </span>
        </div>

        <div className="flex gap-2 border-b border-white/10 bg-black/50 px-3 py-2">
          <NavButton label="Settings" onClick={() => openPage('settings')} />
          <NavButton label="Mine" onClick={() => openPage('mine')} />
          <NavButton label="Search" onClick={() => openPage('search')} />
          <NavButton label="Order" onClick={() => openPage('queue')} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {page !== 'chat' && (
            <div className="mb-3 flex items-center justify-between">
              <button type="button" onClick={() => setPage('chat')} className="rounded-md border border-white/12 bg-white/[0.04] px-3 py-2 font-mono text-[11px] text-white/64 hover:text-white">
                Back
              </button>
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/35">{page}</span>
            </div>
          )}

          {notice && <p className="mb-3 rounded-md border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-[11px] text-white/52">{notice}</p>}

          {page === 'chat' && (
            <div className="space-y-4 pb-3">
              {messages.map((message) => (
                <div key={message.id} className={message.role === 'user' ? 'text-right' : 'text-left'}>
                  <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white/34">{message.role === 'user' ? 'You' : 'Moonbeat'} / {message.time}</p>
                  <div className={['inline-block max-w-[86%] rounded-md border px-4 py-3 text-sm leading-relaxed', message.role === 'user' ? 'border-white/12 bg-white/[0.065] text-white/78' : 'border-black bg-black text-white/86'].join(' ')}>
                    {message.text}
                  </div>
                </div>
              ))}
            </div>
          )}

          {page === 'settings' && (
            <div className="space-y-3">
              <button type="button" onClick={loadCliStatus} className="w-full rounded-md border border-emerald-300/30 bg-emerald-400/10 px-4 py-3 font-mono text-sm text-emerald-100 transition-transform active:scale-[0.98]">Check local player</button>
              <div className="rounded-md border border-white/10 bg-black/35 px-4 py-3 font-mono text-[11px] leading-relaxed text-white/52">
                <p>ncm-cli: {cliStatus?.installed ? 'installed' : 'not ready'}</p>
                <p>API config: {cliStatus?.configured ? 'configured' : 'needs App ID + Private Key'}</p>
                <p>mpv: {cliStatus?.mpvInstalled ? 'installed' : 'missing'}</p>
                <p className="mt-2 text-white/70">{cliStatus?.message ?? 'Checking local player...'}</p>
              </div>
              <button type="button" onClick={loadQr} className="w-full rounded-md bg-white px-4 py-3 font-mono text-sm text-black transition-transform active:scale-[0.98]">QR login</button>
              {qrImage && (
                <div className="rounded-md border border-white/10 bg-white p-4 text-black">
                  {qrImage.startsWith('data:') || qrImage.startsWith('http') ? <img src={qrImage} alt="NetEase login QR" className="mx-auto h-40 w-40 object-contain" /> : <p className="break-all font-mono text-xs">{qrImage}</p>}
                  <p className="mt-3 text-center font-mono text-xs text-black/55">Status: {qrStatus || 'waiting'}</p>
                </div>
              )}
              <button type="button" onClick={loadLogin} className="w-full rounded-md border border-white/12 bg-white/[0.05] px-4 py-3 font-mono text-sm text-white/72 hover:text-white">H5 login link</button>
              {loginUrl && <a href={loginUrl} target="_blank" rel="noreferrer" className="block rounded-md border border-emerald-300/30 bg-emerald-400/10 px-4 py-3 font-mono text-xs text-emerald-100">Open NetEase authorization</a>}
              <p className="rounded-md border border-white/10 bg-black/35 px-4 py-3 font-mono text-[11px] leading-relaxed text-white/48">
                For real sound, Moonbeat uses ncm-cli as the local player layer. It needs the full NetEase Private Key configured and mpv installed on Windows.
              </p>
            </div>
          )}

          {page === 'mine' && (
            <div>
              <div className="mb-3 rounded-md border border-white/10 bg-white/[0.04] p-3">
                {profile?.avatarUrl && <img src={profile.avatarUrl} alt="" className="mb-3 h-12 w-12 rounded-full object-cover" />}
                <p className="font-mono text-sm text-white/80">{profile?.nickname ?? (neteaseSession ? 'NetEase account connected' : 'Not logged in')}</p>
                <p className="mt-1 truncate font-mono text-[11px] text-white/36">{profile?.userId ? `ID ${profile.userId}` : 'Scan QR in Settings to view profile and playlists.'}</p>
              </div>
              {!selectedPlaylist && (
                <>
                  <button type="button" onClick={loadPlaylists} className="mb-3 w-full rounded-md border border-white/12 bg-white/[0.05] px-4 py-3 font-mono text-sm text-white/72 hover:text-white">Refresh my playlists</button>
                  {playlists.map((playlist) => (
                    <button key={playlist.id} type="button" onClick={() => loadPlaylistTracks(playlist)} className="block w-full border-b border-white/[0.06] py-3 text-left transition-colors hover:text-emerald-100">
                      <span className="block truncate font-mono text-sm text-white/78">{playlist.name}</span>
                      <span className="font-mono text-[11px] text-white/34">{playlist.trackCount ?? 0} songs · Open</span>
                    </button>
                  ))}
                </>
              )}
              {selectedPlaylist && (
                <div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlaylist(null)
                        setPlaylistTracks([])
                        setPlaylistError('')
                      }}
                      className="rounded-md border border-white/12 bg-white/[0.04] px-3 py-2 font-mono text-[11px] text-white/64 hover:text-white"
                    >
                      Back to playlists
                    </button>
                    <button type="button" onClick={() => playlistTracks.forEach((item) => void addToQueue(item))} className="rounded-md border border-emerald-300/30 bg-emerald-400/10 px-3 py-2 font-mono text-[11px] text-emerald-100">
                      Add all
                    </button>
                  </div>
                  <p className="mb-2 truncate font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-300/70">{selectedPlaylist.name}</p>
                  {playlistLoading && <p className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-4 text-center font-mono text-xs text-white/42">Loading tracks...</p>}
                  {playlistError && <p className="rounded-md border border-red-300/20 bg-red-500/10 px-3 py-3 font-mono text-xs text-red-100/70">{playlistError}</p>}
                  {!playlistLoading && !playlistError && !playlistTracks.length && <p className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-4 text-center font-mono text-xs text-white/42">No tracks returned.</p>}
                  {playlistTracks.map((item) => <TrackRow key={trackKey(item)} track={item} actionLabel="Add" onAction={() => addToQueue(item)} onSelect={() => addToQueue(item, true)} />)}
                </div>
              )}
            </div>
          )}

          {page === 'search' && (
            <div>
              <form onSubmit={searchSongs} className="mb-3 flex gap-2">
                <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search songs" className="h-11 min-w-0 flex-1 rounded-md border border-white/10 bg-black/55 px-3 font-mono text-sm text-white/78 outline-none placeholder:text-white/25 focus:border-emerald-300/45" />
                <button type="submit" className="rounded-md bg-white px-4 font-mono text-sm text-black">Search</button>
              </form>
              {searchResults.map((item) => <TrackRow key={trackKey(item)} track={item} actionLabel="Add" onAction={() => addToQueue(item)} onSelect={() => addToQueue(item, true)} />)}
            </div>
          )}

          {page === 'queue' && (
            <div>
              {queue.map((item, index) => (
                <TrackRow
                  key={`${trackKey(item)}-${index}`}
                  track={item}
                  active={index === queueIndex}
                  actionLabel="Remove"
                  onAction={() => {
                    setQueue((items) => items.filter((_, itemIndex) => itemIndex !== index))
                    if (index <= queueIndex) setQueueIndex((value) => Math.max(0, value - 1))
                  }}
                  onSelect={() => setCurrentTrack(index)}
                />
              ))}
            </div>
          )}
        </div>

        {page === 'chat' ? (
          <form onSubmit={submit} className="border-t border-white/10 bg-black/45 px-5 py-4">
            <div className="flex items-center gap-3">
              <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Talk to Moonbeat..." disabled={thinking} className="h-12 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/70 px-4 font-mono text-sm text-white/78 outline-none transition-colors placeholder:text-white/28 focus:border-emerald-300/45" />
              <button type="submit" className="button button-send grid h-14 w-14 place-items-center rounded-full px-0 text-2xl" aria-label="Send to Moonbeat" disabled={thinking}>
                {thinking ? '...' : <ArrowUpIcon />}
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-white/30">
              <span>Moonbeat FM</span>
              <Waveform active={playing} />
              <span>{queue.length} queued</span>
            </div>
          </form>
        ) : (
          <div className="border-t border-white/10 bg-black/45 px-5 py-3">
            <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-white/30">
              <span>Moonbeat FM</span>
              <Waveform active={playing} />
              <span>{queue.length} queued</span>
            </div>
          </div>
        )}
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes moonbeatBars {
          from { transform: scaleY(0.45); opacity: 0.45; }
          to { transform: scaleY(1); opacity: 0.95; }
        }
        @keyframes moonbeatLyric {
          from { transform: translateY(0); opacity: 0.92; }
          50% { transform: translateY(-5px); opacity: 1; }
          to { transform: translateY(0); opacity: 0.92; }
        }
      ` }} />
    </section>
      )}
    </>
  )
}
