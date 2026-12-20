import { NextResponse } from 'next/server';
import { getTask, updateTask } from '@/lib/store';
import { isAuthed } from '@/lib/auth';
import { N8nError, publishVideo } from '@/lib/n8n';
import { buildDescription } from '@/lib/description';
import type { TaskRecord } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PLATFORMS = new Set(['tiktok', 'buffer', 'facebook', 'youtube', 'manual']);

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

  const taskId = typeof body?.taskId === 'string' ? body.taskId : '';
  if (!taskId) return NextResponse.json({ error: 'Thiếu taskId.' }, { status: 400 });

  const task = await getTask(taskId);
  if (!task) return NextResponse.json({ error: 'Không tìm thấy task.' }, { status: 404 });
  if (!task.videoUrl) {
    return NextResponse.json(
      { error: 'Video chưa hoàn thành, chưa thể publish.' },
      { status: 409 },
    );
  }

  const platform = String(body?.platform || 'tiktok').toLowerCase();
  if (!PLATFORMS.has(platform)) {
    return NextResponse.json(
      { error: 'platform phải là tiktok | buffer | facebook | youtube | manual.' },
      { status: 400 },
    );
  }

  const description =
    typeof body?.description === 'string' && body.description.trim()
      ? body.description.slice(0, 2200)
      : buildDescription(task);

  const privacy = ['public', 'friends', 'self'].includes(body?.privacy)
    ? body.privacy
    : 'public';

  const scheduleTime =
    typeof body?.scheduleTime === 'string' && body.scheduleTime
      ? body.scheduleTime
      : null;

  const payload = {
    platform,
    taskId: task.id,
    n8nTaskId: task.n8nTaskId ?? null,
    videoUrl: task.videoUrl,
    products: task.products,
    topic: task.topic ?? null,
    description,
    privacy,
    scheduleTime,
  };

  try {
    const result = await publishVideo(payload);
    const updated = await updateTask(task.id, {
      publish: {
        platform,
        status: 'queued',
        at: new Date().toISOString(),
        result,
      },
    });
    return NextResponse.json({ ok: true, result, task: updated });
  } catch (err) {
    const message =
      err instanceof N8nError
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Không thể gọi webhook publish.';

    await updateTask(task.id, {
      publish: {
        platform,
        status: 'failed',
        at: new Date().toISOString(),
        result: { error: message },
      },
    }).catch(() => undefined);

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
