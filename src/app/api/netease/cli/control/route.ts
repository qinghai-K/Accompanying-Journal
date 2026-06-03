import { NextRequest, NextResponse } from 'next/server'
import { ncmControl, ncmPlaySong } from '@/lib/netease/cli'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as {
    action?: string
    value?: number
    track?: { id?: string; encryptedId?: string; originalId?: string }
  }

  const action = body.action ?? ''
  const result = action === 'play'
    ? await ncmPlaySong(body.track ?? {})
    : await ncmControl(action, body.value)

  return NextResponse.json({ data: result }, { status: result.ok ? 200 : 400 })
}
