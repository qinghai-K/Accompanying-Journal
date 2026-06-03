import { NextResponse } from 'next/server'
import { getLoginQr } from '@/lib/netease/client'
import { getWebLoginQr } from '@/lib/netease/web-login'

export async function GET() {
  const result = await getLoginQr()
  const raw = result.raw && typeof result.raw === 'object' ? result.raw as Record<string, unknown> : {}
  if (result.configured && (raw.code === 404 || raw.code === 400)) {
    const fallback = await getWebLoginQr()
    return NextResponse.json({ ...fallback, fallbackFrom: result }, { status: 200 })
  }
  return NextResponse.json(result, { status: result.configured ? 200 : 501 })
}
