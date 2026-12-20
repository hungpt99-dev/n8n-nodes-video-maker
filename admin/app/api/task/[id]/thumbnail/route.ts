import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';
import { getTask } from '@/lib/store';
import { isAuthed } from '@/lib/auth';
import { extractFrame } from '@/lib/ffmpeg';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Extracts a cover frame from the finished video with FFmpeg.
 * Cache lives in .data/thumbs; on read-only platforms (Vercel) it still works
 * via /tmp but is regenerated on every request.
 */
export async function GET(
  req: Request,
  { params }: { params: { id: string } },
) {
  if (!(await isAuthed(req))) {
    return NextResponse.json({ error: 'Không có quyền.' }, { status: 401 });
  }

  const task = await getTask(params.id);
  if (!task) {
    return NextResponse.json({ error: 'Không tìm thấy task.' }, { status: 404 });
  }

  if (!task.videoUrl) {
    return NextResponse.json(
      { error: 'Video chưa sẵn sàng, chưa thể tạo ảnh bìa.' },
      { status: 409 },
    );
  }

  if (!/^https?:\/\//i.test(task.videoUrl)) {
    return NextResponse.json(
      { error: 'URL video phải là http(s) để FFmpeg tải về.' },
      { status: 400 },
    );
  }

  const hash = createHash('sha256').update(task.videoUrl).digest('hex').slice(0, 16);
  const cacheDir = path.join(process.cwd(), '.data', 'thumbs');
  const cacheFile = path.join(cacheDir, `${params.id}-${hash}.jpg`);

  try {
    const cached = await fs.readFile(cacheFile);
    return new Response(cached, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, max-age=86400',
      },
    });
  } catch {
    // miss
  }

  const tmp = path.join(os.tmpdir(), `vm-cover-${randomUUID()}.jpg`);
  const ok = await extractFrame(task.videoUrl, tmp, {
    atSeconds: 2,
    maxWidth: 1280,
  });

  if (!ok) {
    await fs.unlink(tmp).catch(() => undefined);
    return NextResponse.json(
      { error: 'Không trích xuất được khung hình. Kiểm tra URL video có công khai với server chạy admin.' },
      { status: 502 },
    );
  }

  const buffer = await fs.readFile(tmp);
  await fs.unlink(tmp).catch(() => undefined);

  try {
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(cacheFile, buffer);
  } catch {
    // Không cache được (Vercel/read-only) — vẫn trả ảnh.
  }

  return new Response(buffer, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, max-age=86400',
      'Content-Disposition': `inline; filename="cover-${params.id}.jpg"`,
    },
  });
}
