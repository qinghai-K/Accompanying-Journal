import { NextRequest, NextResponse } from 'next/server'
import { searchMusic } from '@/lib/netease/client'
import { searchWebMusic } from '@/lib/netease/web-login'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const keyword = url.searchParams.get('keyword') ?? url.searchParams.get('q') ?? ''
  const limit = Number(url.searchParams.get('limit') ?? 10)
  const offset = Number(url.searchParams.get('offset') ?? 0)
  const accessToken = url.searchParams.get('accessToken') ?? undefined
  const cookie = url.searchParams.get('cookie') ?? undefined

  if (!keyword.trim()) {
    return NextResponse.json({ error: 'keyword is required' }, { status: 400 })
  }

  if (cookie) {
    const result = await searchWebMusic(cookie, keyword.trim(), limit, offset)
    return NextResponse.json(result)
  }

  const result = await searchMusic(keyword.trim(), limit, offset, accessToken)
  return NextResponse.json(result, { status: result.configured ? 200 : 501 })
}
