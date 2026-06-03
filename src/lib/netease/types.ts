export interface NetEaseTrack {
  id?: string
  encryptedId?: string
  originalId?: string
  title: string
  artist: string
  album?: string
  duration: number
  cue?: string
  coverUrl?: string
  audioUrl?: string
  raw?: unknown
}

export interface NetEaseLyricLine {
  time: number
  text: string
}

export interface NetEasePlaylist {
  id: string
  name: string
  coverUrl?: string
  trackCount?: number
  creatorName?: string
  raw?: unknown
}

export interface NetEaseApiResponse<T = unknown> {
  provider: 'netease-cloud-music'
  configured: boolean
  docId?: string
  upstreamPath?: string
  data?: T
  raw?: unknown
  error?: string
  missing?: string[]
}

export interface NetEaseSearchResult {
  songs: NetEaseTrack[]
  playlists: NetEasePlaylist[]
  raw?: unknown
}
