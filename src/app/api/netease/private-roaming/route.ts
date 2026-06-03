import { NextRequest, NextResponse } from 'next/server'
import { getPrivateRoaming } from '@/lib/netease/client'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const limit = Number(url.searchParams.get('limit') ?? 12)
  const result = await getPrivateRoaming(limit)
  return NextResponse.json(result, { status: result.configured ? 200 : 501 })
}
