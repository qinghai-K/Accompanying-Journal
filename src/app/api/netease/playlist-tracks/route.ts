import { NextRequest, NextResponse } from 'next/server'
import { getPlaylistTracks } from '@/lib/netease/client'
import { getWebPlaylistTracks } from '@/lib/netease/web-login'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const playlistId = url.searchParams.get('playlistId') ?? url.searchParams.get('id')
  const limit = Number(url.searchParams.get('limit') ?? 50)
  const offset = Number(url.searchParams.get('offset') ?? 0)
  const accessToken = url.searchParams.get('accessToken') ?? undefined
  const cookie = url.searchParams.get('cookie') ?? undefined

  if (!playlistId) {
    return NextResponse.json({ error: 'playlistId is required' }, { status: 400 })
  }

  if (cookie) {
    try {
      const result = await getWebPlaylistTracks(cookie, playlistId, limit, offset)
      return NextResponse.json(result)
    } catch (error) {
      return NextResponse.json({
        provider: 'netease-web-login',
        configured: true,
        data: [],
        error: error instanceof Error ? error.message : 'Failed to load playlist tracks',
      }, { status: 502 })
    }
  }

  const result = await getPlaylistTracks(playlistId, limit, offset, accessToken)
  return NextResponse.json(result, { status: result.configured ? 200 : 501 })
}
