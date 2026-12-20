import { NextResponse, type NextRequest } from 'next/server';
import { apiKeyMatches, verifySessionToken, SESSION_COOKIE } from '@/lib/auth';

export async function middleware(req: NextRequest) {
  // Health + auth endpoints must stay reachable.
  if (
    req.nextUrl.pathname === '/api/health' ||
    req.nextUrl.pathname.startsWith('/api/auth/')
  ) {
    return NextResponse.next();
  }

  if (!process.env.ADMIN_PASSWORD) {
    return NextResponse.next();
  }

  if (req.nextUrl.pathname === '/login') {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const key = req.headers.get('x-api-key');
  const authed =
    (await verifySessionToken(token)) || (await apiKeyMatches(key));

  if (authed) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL('/login', req.url);
  url.searchParams.set('next', `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/', '/login', '/api/:path*'],
};
