import { NextResponse } from 'next/server'
import { getNcmCliStatus } from '@/lib/netease/cli'

export const runtime = 'nodejs'

export async function GET() {
  const status = await getNcmCliStatus()
  return NextResponse.json({ data: status })
}
