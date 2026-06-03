import QRCode from 'qrcode'
import fs from 'fs'
import os from 'os'
import path from 'path'

const anonymousTokenPath = path.resolve(os.tmpdir(), 'anonymous_token')
if (!fs.existsSync(anonymousTokenPath)) {
  fs.writeFileSync(anonymousTokenPath, '', 'utf8')
}

const request = require('NeteaseCloudMusicApi/util/request')
const loginQrKey = require('NeteaseCloudMusicApi/module/login_qr_key')
const loginQrCheck = require('NeteaseCloudMusicApi/module/login_qr_check')
const userAccount = require('NeteaseCloudMusicApi/module/user_account')
const userPlaylist = require('NeteaseCloudMusicApi/module/user_playlist')
const playlistTrackAll = require('NeteaseCloudMusicApi/module/playlist_track_all')
const cloudsearch = require('NeteaseCloudMusicApi/module/cloudsearch')
const songUrl = require('NeteaseCloudMusicApi/module/song_url_v1')
const lyric = require('NeteaseCloudMusicApi/module/lyric')

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {}
}

function firstString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return undefined
}

export async function getWebLoginQr() {
  const keyResult = await loginQrKey({}, request)
  const keyBody = asRecord(keyResult.body)
  const keyData = asRecord(keyBody.data)
  const qrKey = firstString(keyData.unikey, keyData.key)

  if (!qrKey) {
    return {
      provider: 'netease-web-login',
      configured: true,
      error: 'NetEase web login did not return a QR key.',
      raw: keyResult.body,
    }
  }

  const qrUrl = `https://music.163.com/login?codekey=${encodeURIComponent(qrKey)}`
  const qrImage = await QRCode.toDataURL(qrUrl)

  return {
    provider: 'netease-web-login',
    configured: true,
    data: {
      qrKey,
      qrUrl,
      qrImage,
      raw: { key: keyResult.body },
    },
  }
}

export async function pollWebLoginQrStatus(qrKey: string) {
  const result = await loginQrCheck({ key: qrKey }, request)
  const body = asRecord(result.body)
  const status = firstString(body.code)
  const rawCookie = firstString(body.cookie, result.cookie?.join(';'))
  const cookie = status === '803' && rawCookie?.includes('MUSIC_U=') ? rawCookie : undefined

  return {
    provider: 'netease-web-login',
    configured: true,
    data: {
      status,
      message: firstString(body.message),
      cookie,
      raw: result.body,
    },
  }
}

function getNested(value: unknown, path: string[]) {
  return path.reduce<unknown>((current, key) => asRecord(current)[key], value)
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function firstNumber(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  }
  return undefined
}

function normalizeArtist(raw: Record<string, unknown>) {
  const artists = asArray(raw.artists ?? raw.ar)
    .map((item) => firstString(asRecord(item).name))
    .filter(Boolean)
  return artists.join(', ') || firstString(raw.artistName, raw.artist) || 'NetEase Cloud Music'
}

function normalizeTrack(raw: unknown) {
  const item = asRecord(raw)
  const duration = firstNumber(item.duration, item.dt) ?? 240
  return {
    id: firstString(item.id, item.songId),
    encryptedId: firstString(item.id, item.songId),
    originalId: firstString(item.id, item.songId),
    title: firstString(item.name, item.songName, item.title) ?? 'Untitled',
    artist: normalizeArtist(item),
    album: firstString(asRecord(item.album).name, asRecord(item.al).name),
    duration: duration > 1000 ? Math.round(duration / 1000) : duration,
    coverUrl: firstString(asRecord(item.album).picUrl, asRecord(item.al).picUrl, item.picUrl),
    audioUrl: firstString(item.url),
    raw,
  }
}

function normalizePlaylist(raw: unknown) {
  const item = asRecord(raw)
  return {
    id: firstString(item.id) ?? '',
    name: firstString(item.name) ?? 'Untitled playlist',
    coverUrl: firstString(item.coverImgUrl),
    trackCount: firstNumber(item.trackCount),
    creatorName: firstString(asRecord(item.creator).nickname),
    raw,
  }
}

function parseLrcTime(raw: string) {
  const match = raw.match(/(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?/)
  if (!match) return 0
  return Number(match[1]) * 60 + Number(match[2]) + Number((match[3] ?? '0').padEnd(3, '0')) / 1000
}

function parseLyricLines(text?: string) {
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

export async function getWebProfile(cookie: string) {
  const result = await userAccount({ cookie }, request)
  const body = result.body
  return {
    provider: 'netease-web-login',
    configured: true,
    data: {
      userId: firstString(getNested(body, ['profile', 'userId']), getNested(body, ['account', 'id'])),
      nickname: firstString(getNested(body, ['profile', 'nickname'])),
      avatarUrl: firstString(getNested(body, ['profile', 'avatarUrl'])),
      raw: body,
    },
  }
}

export async function getWebPlaylists(cookie: string, limit = 30, offset = 0) {
  const profile = await getWebProfile(cookie)
  const uid = profile.data.userId
  if (!uid) return { provider: 'netease-web-login', configured: true, data: [], raw: profile.data.raw }
  const result = await userPlaylist({ cookie, uid, limit, offset }, request)
  return {
    provider: 'netease-web-login',
    configured: true,
    data: asArray(getNested(result.body, ['playlist'])).map(normalizePlaylist).filter((item) => item.id),
    raw: result.body,
  }
}

export async function getWebPlaylistTracks(cookie: string, playlistId: string, limit = 50, offset = 0) {
  const result = await playlistTrackAll({ cookie, id: playlistId, limit, offset }, request)
  return {
    provider: 'netease-web-login',
    configured: true,
    data: asArray(getNested(result.body, ['songs'])).map(normalizeTrack),
    raw: result.body,
  }
}

export async function searchWebMusic(cookie: string, keyword: string, limit = 20, offset = 0) {
  const result = await cloudsearch({ cookie, keywords: keyword, limit, offset, type: 1 }, request)
  return {
    provider: 'netease-web-login',
    configured: true,
    data: {
      songs: asArray(getNested(result.body, ['result', 'songs'])).map(normalizeTrack),
      playlists: [],
      raw: result.body,
    },
  }
}

export async function getWebSongUrl(cookie: string, id: string) {
  const result = await songUrl({ cookie, id, level: 'exhigh' }, request)
  const first = asRecord(asArray(getNested(result.body, ['data']))[0])
  return {
    provider: 'netease-web-login',
    configured: true,
    data: {
      audioUrl: firstString(first.url),
      raw: result.body,
    },
  }
}

export async function getWebLyrics(cookie: string, id: string) {
  const result = await lyric({ cookie, id }, request)
  const text = firstString(getNested(result.body, ['lrc', 'lyric']), getNested(result.body, ['yrc', 'lyric']))
  return {
    provider: 'netease-web-login',
    configured: true,
    data: {
      lines: parseLyricLines(text),
      raw: result.body,
    },
  }
}
