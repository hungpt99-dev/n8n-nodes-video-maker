import { NextResponse } from 'next/server';
import { generateVietnameseTts } from '@/lib/tts';
import { isAuthed } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!(await isAuthed(req))) {
    return NextResponse.json({ error: 'Không có quyền.' }, { status: 401 });
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body phải là JSON hợp lệ.' }, { status: 400 });
  }

  const text = typeof body?.text === 'string' ? body.text : '';
  const provider = typeof body?.provider === 'string' ? body.provider : undefined;
  const voice = typeof body?.voice === 'string' ? body.voice : undefined;

  try {
    const result = await generateVietnameseTts(text, { provider, voice });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không tạo được giọng nói.';
    const status = /5000|độ dài|nhất/i.test(message) ? 422 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
