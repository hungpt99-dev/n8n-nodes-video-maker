import { NextResponse } from 'next/server';
import { authConfigured } from '@/lib/auth';
import { storeDriver } from '@/lib/store';
import { ffmpegAvailable } from '@/lib/ffmpeg';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Public liveness/config endpoint — no secrets. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    store: storeDriver(),
    n8nConfigured: Boolean(process.env.N8N_WEBHOOK_URL),
    ttsProvider: process.env.TTS_PROVIDER || 'none',
    authEnabled: authConfigured(),
    ffmpegAvailable: ffmpegAvailable(),
  });
}
