import { NextResponse } from 'next/server';
import { createSessionToken, passwordMatches, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  let body: any = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body phải là JSON hợp lệ.' }, { status: 400 });
  }

  if (!process.env.ADMIN_PASSWORD) {
    return NextResponse.json(
      { error: 'Chưa cấu hình ADMIN_PASSWORD. Không thể đăng nhập.' },
      { status: 503 },
    );
  }

  const password = typeof body?.password === 'string' ? body.password : '';
  if (!(await passwordMatches(password))) {
    return NextResponse.json({ error: 'Mật khẩu không đúng.' }, { status: 401 });
  }

  const token = await createSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
}
