import { NextRequest, NextResponse } from 'next/server'
import { exchangeCodeForToken, getLoginUrl } from '@/lib/netease/client'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state') ?? 'moonbeat'

  if (code) {
    const token = await exchangeCodeForToken(code)
    return NextResponse.json(token, { status: token.configured ? 200 : 501 })
  }

  const login = getLoginUrl(state)
  return NextResponse.json(login, { status: login.configured ? 200 : 501 })
}
