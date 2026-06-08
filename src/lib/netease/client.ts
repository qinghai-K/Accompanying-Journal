import crypto from 'crypto'
import type { NetEaseApiResponse, NetEaseLyricLine, NetEasePlaylist, NetEaseSearchResult, NetEaseTrack } from './types'

type HttpMethod = 'GET' | 'POST'

interface EndpointConfig {
  env: string
  defaultPath: string
  docId: string
}

const BASE_URL = process.env.NETEASE_MUSIC_BASE_URL ?? 'https://openapi.music.163.com'
const APP_ID = process.env.NETEASE_MUSIC_APP_ID ?? process.env.NETEASE_MUSIC_CLIENT_ID ?? ''
const APP_SECRET = process.env.NETEASE_MUSIC_APP_SECRET ?? ''
const ACCESS_TOKEN = process.env.NETEASE_MUSIC_ACCESS_TOKEN ?? ''
const REDIRECT_URI = process.env.NETEASE_MUSIC_REDIRECT_URI ?? ''
const DEVICE_ID = process.env.NETEASE_MUSIC_DEVICE_ID ?? 'moonbeat-local-pwa'
const APP_VERSION = process.env.NETEASE_MUSIC_APP_VERSION ?? '1.0.0'
const CLIENT_IP = process.env.NETEASE_MUSIC_CLIENT_IP ?? '127.0.0.1'
const USER_AGENT = process.env.NETEASE_MUSIC_USER_AGENT ?? 'Moonbeat/1.0'
const SIGN_TYPE = process.env.NETEASE_MUSIC_SIGN_TYPE ?? 'RSA_SHA256'
const PRIVATE_KEY = process.env.NETEASE_MUSIC_PRIVATE_KEY ?? ''
const IOT_DEVICE = {
  deviceType: process.env.NETEASE_MUSIC_DEVICE_TYPE ?? 'andrwear',
  os: process.env.NETEASE_MUSIC_DEVICE_OS ?? 'otos',
  appVer: APP_VERSION,
  channel: process.env.NETEASE_MUSIC_DEVICE_CHANNEL ?? 'hm',
  model: process.env.NETEASE_MUSIC_DEVICE_MODEL ?? 'moonbeat',
  deviceId: DEVICE_ID,
  brand: process.env.NETEASE_MUSIC_DEVICE_BRAND ?? 'hm',
  osVer: process.env.NETEASE_MUSIC_DEVICE_OS_VERSION ?? '8.1.0',
}

const endpoints = {
  login: {
    env: 'NETEASE_LOGIN_PATH',
    defaultPath: '/openapi/music/basic/oauth2/authorize',
    docId: '0adf20d426564597b9219d4c12bf00f7',
  },
  token: {
    env: 'NETEASE_TOKEN_PATH',
    defaultPath: '/openapi/music/basic/oauth2/token',
    docId: '2fa5a885d2644910a4b823dba0c5acf5',
  },
  loginQr: {
    env: 'NETEASE_LOGIN_QR_PATH',
    defaultPath: '/openapi/music/basic/user/oauth2/qrcodekey/get/v2',
    docId: '2bb12a93e71a4be0842243b930c2f33c',
  },
  loginQrStatus: {
    env: 'NETEASE_LOGIN_QR_STATUS_PATH',
    defaultPath: '/openapi/music/basic/oauth2/device/login/qrcode/get',
    docId: '4d0301c68c5d45d8811d7787ee37d2f6',
  },
  privateRoaming: {
    env: 'NETEASE_PRIVATE_ROAMING_PATH',
    defaultPath: '/openapi/music/basic/recommend/private/roam/songs',
    docId: '101ea11ff49c4474bf64761266591298',
  },
  playlists: {
    env: 'NETEASE_PLAYLISTS_PATH',
    defaultPath: '/openapi/music/basic/user/playlists/collect',
    docId: '1b3d86a47f2e45c7bd631bcd26052382',
  },
  playlistTracks: {
    env: 'NETEASE_PLAYLIST_TRACKS_PATH',
    defaultPath: '/openapi/music/basic/playlist/tracks',
    docId: '1d0537d7facc4c398834810d2955123c',
  },
  search: {
    env: 'NETEASE_SEARCH_PATH',
    defaultPath: '/openapi/music/basic/search/song',
    docId: 'b175e0d52550427cbb7cd4735a9de765',
  },
  playRecords: {
    env: 'NETEASE_PLAY_RECORDS_PATH',
    defaultPath: '/openapi/music/basic/play/records/playlists',
    docId: '510ff358fd59450192f8b27c9c479f6d',
  },
  songUrl: {
    env: 'NETEASE_SONG_URL_PATH',
    defaultPath: '/openapi/music/basic/song/url',
    docId: '3d2c9f695ff24f4ea37611614b7f7856',
  },
  lyrics: {
    env: 'NETEASE_LYRICS_PATH',
    defaultPath: '/openapi/music/basic/song/lyric',
    docId: '803202bd65bc469587d05b507dcd31e7',
  },
} satisfies Record<string, EndpointConfig>

class NetEaseConfigError extends Error {
  missing: string[]

  constructor(missing: string[]) {
    super(`NetEase Cloud Music is missing config: ${missing.join(', ')}`)
    this.missing = missing
  }
}

function endpoint(config: EndpointConfig) {
  return process.env[config.env] || config.defaultPath
}

function requiredConfig(includeAccessToken = true) {
  const missing: string[] = []
  if (!APP_ID) missing.push('NETEASE_MUSIC_APP_ID')
  if (!APP_SECRET) missing.push('NETEASE_MUSIC_APP_SECRET')
  if (includeAccessToken && !ACCESS_TOKEN) missing.push('NETEASE_MUSIC_ACCESS_TOKEN')
  return missing
}

function assertConfigured(includeAccessToken = true) {
  const missing = requiredConfig(includeAccessToken)
  if (missing.length) throw new NetEaseConfigError(missing)
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>).sort().map((key) => {
      const record = value as Record<string, unknown>
      return `${JSON.stringify(key)}:${stableStringify(record[key])}`
    }).join(',')}}`
  }
  return JSON.stringify(value)
}

function signPayload(params: Record<string, string>) {
  const base = Object.keys(params)
    .filter((key) => key !== 'sign' && params[key] !== undefined)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')

  return crypto.createHash('md5').update(`${base}${APP_SECRET}`).digest('hex')
}

function normalizePrivateKey(raw: string) {
  const key = raw.trim().replace(/\\n/g, '\n')
  if (!key) return ''
  if (key.includes('BEGIN')) return key
  return `-----BEGIN PRIVATE KEY-----\n${key.match(/.{1,64}/g)?.join('\n') ?? key}\n-----END PRIVATE KEY-----`
}

function signRsaSha256(params: Record<string, string>) {
  const privateKey = normalizePrivateKey(PRIVATE_KEY)
  if (!privateKey) return undefined
  const base = Object.keys(params)
    .filter((key) => key !== 'sign' && key !== 'appSecret' && params[key] !== undefined)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')

  return crypto.createSign('RSA-SHA256').update(base, 'utf8').sign(privateKey, 'base64')
}

function makeCommonParams(bizContent: Record<string, unknown>, accessToken = ACCESS_TOKEN) {
  const timestamp = Date.now().toString()
  const nonce = crypto.randomBytes(8).toString('hex')
  const params: Record<string, string> = {
    appId: APP_ID,
    accessToken,
    timestamp,
    nonce,
    deviceId: DEVICE_ID,
    appVersion: APP_VERSION,
    clientIp: CLIENT_IP,
    bizContent: stableStringify(bizContent),
  }

  params.sign = signPayload(params)
  return params
}

function makeIotParams(bizContent: Record<string, unknown>, accessToken = ACCESS_TOKEN) {
  const params: Record<string, string> = {
    appId: APP_ID,
    signType: SIGN_TYPE,
    accessToken,
    device: JSON.stringify(IOT_DEVICE),
    timestamp: Date.now().toString(),
    bizContent: JSON.stringify(bizContent),
  }

  const sign = signRsaSha256(params)
  if (sign) {
    params.sign = sign
  } else {
    params.appSecret = APP_SECRET
  }

  return params
}

async function callOpenApi<T>(
  config: EndpointConfig,
  bizContent: Record<string, unknown> = {},
  options: { method?: HttpMethod; includeAccessToken?: boolean; accessToken?: string } = {},
): Promise<NetEaseApiResponse<T>> {
  const includeAccessToken = options.includeAccessToken ?? true
  try {
    assertConfigured(includeAccessToken)
  } catch (error) {
    if (error instanceof NetEaseConfigError) {
      return {
        provider: 'netease-cloud-music',
        configured: false,
        docId: config.docId,
        upstreamPath: endpoint(config),
        error: error.message,
        missing: error.missing,
      }
    }
    throw error
  }

  const path = endpoint(config)
  const url = new URL(path, BASE_URL)
  const method = options.method ?? 'POST'
  const params = makeCommonParams(bizContent, options.accessToken ?? ACCESS_TOKEN)
  const init: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT,
    },
    cache: 'no-store',
  }

  if (method === 'GET') {
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value))
  } else {
    init.body = new URLSearchParams(params)
  }

  const res = await fetch(url, init)
  const text = await res.text()
  let raw: unknown = text
  try {
    raw = JSON.parse(text)
  } catch {
    // Section
  }

  if (!res.ok) {
    return {
      provider: 'netease-cloud-music',
      configured: true,
      docId: config.docId,
      upstreamPath: path,
      error: `NetEase upstream ${res.status}`,
      raw,
    }
  }

  return {
    provider: 'netease-cloud-music',
    configured: true,
    docId: config.docId,
    upstreamPath: path,
    raw,
    data: raw as T,
  }
}

async function callIotOpenApi<T>(
  config: EndpointConfig,
  bizContent: Record<string, unknown>,
  options: { method?: HttpMethod; includeAccessToken?: boolean; accessToken?: string } = {},
): Promise<NetEaseApiResponse<T>> {
  const includeAccessToken = options.includeAccessToken ?? false
  try {
    assertConfigured(includeAccessToken)
  } catch (error) {
    if (error instanceof NetEaseConfigError) {
      return {
        provider: 'netease-cloud-music',
        configured: false,
        docId: config.docId,
        upstreamPath: endpoint(config),
        error: error.message,
        missing: error.missing,
      }
    }
    throw error
  }

  const path = endpoint(config)
  const url = new URL(path, BASE_URL)
  const params = makeIotParams(bizContent, options.accessToken ?? ACCESS_TOKEN)
  const method = options.method ?? 'GET'
  const init: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT,
    },
    cache: 'no-store',
  }

  if (method === 'GET') {
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value))
  } else {
    init.body = new URLSearchParams(params)
  }

  const res = await fetch(url, init)
  const text = await res.text()
  let raw: unknown = text
  try {
    raw = JSON.parse(text)
  } catch {
    // Section
  }

  return {
    provider: 'netease-cloud-music',
    configured: true,
    docId: config.docId,
    upstreamPath: path,
    error: res.ok ? undefined : `NetEase upstream ${res.status}`,
    raw,
    data: raw as T,
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {}
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function getNested(value: unknown, keys: string[]): unknown {
  let current = value
  for (const key of keys) current = asRecord(current)[key]
  return current
}

function firstString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return undefined
}

function firstNumber(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  }
  return undefined
}

function normalizeArtist(raw: Record<string, unknown>) {
  const artists = asArray(raw.artists ?? raw.ar ?? raw.singers)
    .map((item) => firstString(asRecord(item).name, asRecord(item).artistName))
    .filter(Boolean)
  return artists.join(', ') || firstString(raw.artistName, raw.artist, raw.singerName) || 'NetEase Cloud Music'
}

export function normalizeTrack(raw: unknown): NetEaseTrack {
  const item = asRecord(raw)
  const duration = firstNumber(item.duration, item.dt, item.playTime, item.songDuration) ?? 240
  return {
    id: firstString(item.id, item.songId, item.resourceId),
    encryptedId: firstString(item.encryptedId, item.encryptId, item.enId, item.resourceId, item.id, item.songId),
    originalId: firstString(item.originalId, item.originId, item.songId, item.id),
    title: firstString(item.name, item.songName, item.title) ?? 'Untitled',
    artist: normalizeArtist(item),
    album: firstString(asRecord(item.album).name, asRecord(item.al).name, item.albumName),
    duration: duration > 1000 ? Math.round(duration / 1000) : duration,
    cue: firstString(item.reason, item.recommendReason, item.algReason),
    coverUrl: firstString(asRecord(item.album).picUrl, asRecord(item.al).picUrl, item.coverUrl, item.picUrl),
    audioUrl: firstString(item.url, item.playUrl, item.audioUrl),
    raw,
  }
}

export function normalizePlaylist(raw: unknown): NetEasePlaylist {
  const item = asRecord(raw)
  return {
    id: firstString(item.id, item.playlistId, item.resourceId) ?? '',
    name: firstString(item.name, item.playlistName, item.title) ?? 'Untitled playlist',
    coverUrl: firstString(item.coverImgUrl, item.coverUrl, item.picUrl),
    trackCount: firstNumber(item.trackCount, item.songCount),
    creatorName: firstString(asRecord(item.creator).nickname, item.creatorName),
    raw,
  }
}

function extractSongs(raw: unknown) {
  const candidates = [
    getNested(raw, ['data', 'songs']),
    getNested(raw, ['data', 'list']),
    getNested(raw, ['data', 'result', 'songs']),
    getNested(raw, ['result', 'songs']),
    getNested(raw, ['songs']),
    getNested(raw, ['data']),
  ]
  return candidates.flatMap(asArray).map(normalizeTrack)
}

function extractPlaylists(raw: unknown) {
  const candidates = [
    getNested(raw, ['data', 'playlists']),
    getNested(raw, ['data', 'playlist']),
    getNested(raw, ['data', 'list']),
    getNested(raw, ['result', 'playlists']),
    getNested(raw, ['playlists']),
  ]
  return candidates.flatMap(asArray).map(normalizePlaylist).filter((item) => item.id)
}

function extractAudioUrl(raw: unknown) {
  const candidates = [
    getNested(raw, ['data', 'url']),
    getNested(raw, ['data', 'playUrl']),
    getNested(raw, ['data', 'audioUrl']),
    getNested(raw, ['data', 'songs', '0', 'url']),
    getNested(raw, ['data', 'list', '0', 'url']),
    getNested(raw, ['url']),
    getNested(raw, ['playUrl']),
    getNested(raw, ['audioUrl']),
  ]

  return firstString(...candidates)
}

function extractQr(raw: unknown) {
  return {
    qrKey: firstString(
      getNested(raw, ['data', 'qrKey']),
      getNested(raw, ['data', 'uniKey']),
      getNested(raw, ['data', 'unikey']),
      getNested(raw, ['qrKey']),
      getNested(raw, ['uniKey']),
      getNested(raw, ['unikey']),
      getNested(raw, ['data', 'key']),
    ),
    qrUrl: firstString(
      getNested(raw, ['data', 'qrCodeUrl']),
      getNested(raw, ['data', 'qrUrl']),
      getNested(raw, ['data', 'url']),
      getNested(raw, ['qrCodeUrl']),
      getNested(raw, ['qrUrl']),
      getNested(raw, ['url']),
    ),
    qrImage: firstString(
      getNested(raw, ['data', 'qrImage']),
      getNested(raw, ['data', 'qrimg']),
      getNested(raw, ['data', 'qrBase64']),
      getNested(raw, ['qrImage']),
      getNested(raw, ['qrimg']),
    ),
    raw,
  }
}

function extractLyricText(raw: unknown) {
  return firstString(
    getNested(raw, ['data', 'lyric']),
    getNested(raw, ['data', 'lrc', 'lyric']),
    getNested(raw, ['data', 'yrc', 'lyric']),
    getNested(raw, ['lrc', 'lyric']),
    getNested(raw, ['yrc', 'lyric']),
    getNested(raw, ['lyric']),
  )
}

function parseLrcTime(raw: string) {
  const match = raw.match(/(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?/)
  if (!match) return 0
  const minutes = Number(match[1])
  const seconds = Number(match[2])
  const millis = Number((match[3] ?? '0').padEnd(3, '0'))
  return minutes * 60 + seconds + millis / 1000
}

function parseLyricLines(text?: string): NetEaseLyricLine[] {
  if (!text) return []
  return text
    .split(/\r?\n/)
    .flatMap((line) => {
      const stamps = [...line.matchAll(/\[(\d{1,2}:\d{2}(?:\.\d{1,3})?)\]/g)]
      const lyricText = line.replace(/\[[^\]]+\]/g, '').trim()
      if (!stamps.length || !lyricText) return []
      return stamps.map((stamp) => ({ time: parseLrcTime(stamp[1]), text: lyricText }))
    })
    .sort((a, b) => a.time - b.time)
}

export function getLoginUrl(state = 'moonbeat') {
  const missing = requiredConfig(false)
  if (missing.length) {
    return {
      provider: 'netease-cloud-music',
      configured: false,
      docId: endpoints.login.docId,
      upstreamPath: endpoint(endpoints.login),
      error: `NetEase Cloud Music is missing config: ${missing.join(', ')}`,
      missing,
    } satisfies NetEaseApiResponse
  }

  const url = new URL(endpoint(endpoints.login), BASE_URL)
  url.searchParams.set('appId', APP_ID)
  url.searchParams.set('responseType', 'code')
  url.searchParams.set('redirectUri', REDIRECT_URI)
  url.searchParams.set('state', state)
  return {
    provider: 'netease-cloud-music',
    configured: true,
    docId: endpoints.login.docId,
    upstreamPath: endpoint(endpoints.login),
    data: { loginUrl: url.toString() },
  } satisfies NetEaseApiResponse<{ loginUrl: string }>
}

export function exchangeCodeForToken(code: string) {
  return callOpenApi(endpoints.token, { code, redirectUri: REDIRECT_URI }, { includeAccessToken: false })
}

export function getLoginQr() {
  return callIotOpenApi(endpoints.loginQr, { type: 2, expiredKey: '300' }, { includeAccessToken: false }).then((response) => ({
    ...response,
    data: response.raw ? extractQr(response.raw) : undefined,
  } satisfies NetEaseApiResponse<{ qrKey?: string; qrUrl?: string; qrImage?: string; raw?: unknown }>))
}

export function pollLoginQrStatus(qrKey: string) {
  return callIotOpenApi(endpoints.loginQrStatus, { key: qrKey, clientId: APP_ID }, { includeAccessToken: false }).then((response) => ({
    ...response,
    data: response.raw ? {
      status: firstString(
        getNested(response.raw, ['data', 'status']),
        getNested(response.raw, ['data', 'code']),
        getNested(response.raw, ['status']),
        getNested(response.raw, ['code']),
      ),
      message: firstString(
        getNested(response.raw, ['data', 'msg']),
        getNested(response.raw, ['message']),
        getNested(response.raw, ['msg']),
      ),
      accessToken: firstString(
        getNested(response.raw, ['data', 'accessToken', 'accessToken']),
        getNested(response.raw, ['data', 'accessToken']),
        getNested(response.raw, ['accessToken']),
      ),
      refreshToken: firstString(
        getNested(response.raw, ['data', 'accessToken', 'refreshToken']),
        getNested(response.raw, ['data', 'refreshToken']),
        getNested(response.raw, ['refreshToken']),
      ),
      expireTime: firstNumber(
        getNested(response.raw, ['data', 'accessToken', 'expireTime']),
        getNested(response.raw, ['data', 'expireTime']),
        getNested(response.raw, ['expireTime']),
      ),
      raw: response.raw,
    } : undefined,
  } satisfies NetEaseApiResponse<{ status?: string; message?: string; accessToken?: string; refreshToken?: string; expireTime?: number; raw?: unknown }>))
}

export async function getPrivateRoaming(limit = 12) {
  const response = await callOpenApi(endpoints.privateRoaming, { limit })
  return {
    ...response,
    data: response.raw ? extractSongs(response.raw) : undefined,
  } satisfies NetEaseApiResponse<NetEaseTrack[]>
}

export async function getPlaylists(limit = 30, offset = 0, accessToken?: string) {
  const response = await callOpenApi(endpoints.playlists, { limit, offset }, { accessToken })
  return {
    ...response,
    data: response.raw ? extractPlaylists(response.raw) : undefined,
  } satisfies NetEaseApiResponse<NetEasePlaylist[]>
}

export async function getPlaylistTracks(playlistId: string, limit = 50, offset = 0, accessToken?: string) {
  const response = await callOpenApi(endpoints.playlistTracks, { playlistId, limit, offset }, { accessToken })
  return {
    ...response,
    data: response.raw ? extractSongs(response.raw) : undefined,
  } satisfies NetEaseApiResponse<NetEaseTrack[]>
}

export async function searchMusic(keyword: string, limit = 10, offset = 0, accessToken?: string) {
  const response = await callOpenApi(endpoints.search, { keyword, limit, offset }, { accessToken })
  const data: NetEaseSearchResult | undefined = response.raw ? {
    songs: extractSongs(response.raw),
    playlists: extractPlaylists(response.raw),
    raw: response.raw,
  } : undefined
  return {
    ...response,
    data,
  } satisfies NetEaseApiResponse<NetEaseSearchResult>
}

export function getPlayRecords(limit = 30, offset = 0) {
  return callOpenApi(endpoints.playRecords, { limit, offset })
}

export function getSongUrl(songId: string, accessToken?: string) {
  return callOpenApi(endpoints.songUrl, { songId }, { accessToken }).then((response) => ({
    ...response,
    data: response.raw ? { audioUrl: extractAudioUrl(response.raw), raw: response.raw } : undefined,
  } satisfies NetEaseApiResponse<{ audioUrl?: string; raw?: unknown }>))
}

export function getLyrics(songId: string) {
  return callOpenApi(endpoints.lyrics, { songId }).then((response) => ({
    ...response,
    data: response.raw ? {
      lines: parseLyricLines(extractLyricText(response.raw)),
      raw: response.raw,
    } : undefined,
  } satisfies NetEaseApiResponse<{ lines: NetEaseLyricLine[]; raw?: unknown }>))
}
