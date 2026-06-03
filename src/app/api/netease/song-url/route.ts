import { NextRequest, NextResponse } from 'next/server'
import { getSongUrl } from '@/lib/netease/client'
import { getWebSongUrl } from '@/lib/netease/web-login'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const songId = url.searchParams.get('songId') ?? url.searchParams.get('id')
  const accessToken = url.searchParams.get('accessToken') ?? undefined
  const cookie = url.searchParams.get('cookie') ?? undefined

  if (!songId) {
    return NextResponse.json({ error: 'songId is required' }, { status: 400 })
  }

  if (cookie) {
    const result = await getWebSongUrl(cookie, songId)
    return NextResponse.json(result)
  }

  const result = await getSongUrl(songId, accessToken)
  return NextResponse.json(result, { status: result.configured ? 200 : 501 })
}
