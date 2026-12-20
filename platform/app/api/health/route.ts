import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "video-maker-platform",
    time: new Date().toISOString(),
    supabase: Boolean(
      process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ),
    n8n: Boolean(process.env.N8N_BASE_URL),
    tts: process.env.TTS_PROVIDER ?? "none",
    vercel: process.env.VERCEL === "1",
  });
}
