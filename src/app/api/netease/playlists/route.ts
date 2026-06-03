import { NextRequest, NextResponse } from 'next/server'
import { getPlaylists } from '@/lib/netease/client'
import { getWebPlaylists } from '@/lib/netease/web-login'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const limit = Number(url.searchParams.get('limit') ?? 30)
  const offset = Number(url.searchParams.get('offset') ?? 0)
  const accessToken = url.searchParams.get('accessToken') ?? undefined
  const cookie = url.searchParams.get('cookie') ?? undefined
  if (cookie) {
    const result = await getWebPlaylists(cookie, limit, offset)
    return NextResponse.json(result)
  }
  const result = await getPlaylists(limit, offset, accessToken)
  return NextResponse.json(result, { status: result.configured ? 200 : 501 })
}
