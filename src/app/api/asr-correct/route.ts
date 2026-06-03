import { NextRequest, NextResponse } from 'next/server'

export interface CorrectionResult {
  rawText: string
  correctedText: string
  changed: boolean
  confidence: number
  reason: string
}

export async function POST(req: NextRequest) {
  let rawText = ''

  try {
    const body = await req.json()
    rawText = String(body.rawText ?? '').trim()
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  if (!rawText) {
    return NextResponse.json({ error: 'Empty rawText' }, { status: 400 })
  }

  return NextResponse.json({
    rawText,
    correctedText: rawText,
    changed: false,
    confidence: 1.0,
    reason: 'English ASR transcript kept unchanged',
  } satisfies CorrectionResult)
}
