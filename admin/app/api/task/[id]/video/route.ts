import { NextResponse } from 'next/server';
import { getTask } from '@/lib/store';
import { isAuthed } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Same-origin proxy for the finished video.
 * - avoids CORS / browser network restrictions when n8n lives on another host
 * - supports Range requests so <video> seeking works
 * - keeps the original URL in the record for "copy link"
 */
export async function GET(
  req: Request,
  { params }: { params: { id: string } },
) {
  if (!(await isAuthed(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const task = await getTask(params.id);
  if (!task) {
    return NextResponse.json({ error: 'Không tìm thấy task.' }, { status: 404 });
  }
  if (!task.videoUrl) {
    return NextResponse.json(
      { error: 'Video chưa sẵn sàng.' },
      { status: 409 },
    );
  }
  if (!/^https?:\/\//i.test(task.videoUrl)) {
    return NextResponse.json(
      { error: 'URL video phải là http(s) để proxy.' },
      { status: 400 },
    );
  }

  const range = req.headers.get('range');
  const upstream = await fetch(task.videoUrl, {
    headers: range ? { Range: range } : {},
    cache: 'no-store',
  }).catch(() => null);

  if (!upstream) {
    return NextResponse.json(
      { error: 'Không tải được video từ nguồn gốc.' },
      { status: 502 },
    );
  }

  if (!upstream.ok) {
    return NextResponse.json(
      { error: `Nguồn video trả về HTTP ${upstream.status}.` },
      { status: 502 },
    );
  }

  const headers = new Headers();
  const contentType = upstream.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);
  const contentLength = upstream.headers.get('content-length');
  if (contentLength) headers.set('Content-Length', contentLength);
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) headers.set('Content-Range', contentRange);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'private, max-age=3600');
  headers.set('X-Content-Type-Options', 'nosniff');

  return new Response(upstream.body, {
    status: upstream.status,
    headers,
  });
}
