import { NextResponse } from 'next/server';

/**
 * Return the credentials required by SDK initialization.
 * appSecret is not hard-coded into the frontend bundle; it is fetched at runtime.
 *
 * Note: the official SDK requires appSecret on the frontend, so the secret eventually reaches the browser.
 * This is an SDK limitation and can be replaced if an official token-based auth flow becomes available.
 */
export async function POST() {
  const appId = process.env.NEXT_PUBLIC_XINGYUN_APP_ID;
  const appSecret = process.env.XINGYUN_APP_SECRET;

  if (!appId || !appSecret) {
    console.error('[xingyun] missing environment variables', { appId: !!appId, appSecret: !!appSecret });
    return NextResponse.json({ error: 'Server configuration is missing' }, { status: 500 });
  }

  return NextResponse.json({ appId, appSecret });
}
