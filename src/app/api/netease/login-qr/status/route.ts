import { NextRequest, NextResponse } from 'next/server'
import { pollLoginQrStatus } from '@/lib/netease/client'
import { pollWebLoginQrStatus } from '@/lib/netease/web-login'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const qrKey = url.searchParams.get('qrKey') ?? url.searchParams.get('key') ?? ''

  if (!qrKey) {
    return NextResponse.json({ error: 'qrKey is required' }, { status: 400 })
  }

  const result = await pollLoginQrStatus(qrKey)
  const raw = result.raw && typeof result.raw === 'object' ? result.raw as Record<string, unknown> : {}
  if (result.configured && (raw.code === 404 || raw.code === 400)) {
    const fallback = await pollWebLoginQrStatus(qrKey)
    return NextResponse.json({ ...fallback, fallbackFrom: result }, { status: 200 })
  }
  return NextResponse.json(result, { status: result.configured ? 200 : 501 })
}
