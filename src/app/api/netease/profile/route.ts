import { NextRequest, NextResponse } from 'next/server'
import { getWebProfile } from '@/lib/netease/web-login'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const cookie = url.searchParams.get('cookie') ?? undefined

  if (!cookie) {
    return NextResponse.json({ error: 'cookie is required' }, { status: 400 })
  }

  const result = await getWebProfile(cookie)
  return NextResponse.json(result)
}
