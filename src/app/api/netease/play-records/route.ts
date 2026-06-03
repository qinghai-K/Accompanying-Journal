import { NextRequest, NextResponse } from 'next/server'
import { getPlayRecords } from '@/lib/netease/client'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const limit = Number(url.searchParams.get('limit') ?? 30)
  const offset = Number(url.searchParams.get('offset') ?? 0)
  const result = await getPlayRecords(limit, offset)
  return NextResponse.json(result, { status: result.configured ? 200 : 501 })
}
