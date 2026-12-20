import { NextResponse } from 'next/server';
import { getTask, updateTask } from '@/lib/store';
import { isAuthed } from '@/lib/auth';
import type { TaskStatus } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUSES: TaskStatus[] = ['queued', 'rendering', 'done', 'failed'];

/**
 * Callback used by the n8n workflow to report the final result.
 * Send `x-api-key: ${ADMIN_API_KEY}` (or a browser session cookie) in the header.
 */
export async function POST(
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

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body phải là JSON hợp lệ.' }, { status: 400 });
  }

  const status = body?.status as TaskStatus;
  if (!STATUSES.includes(status)) {
    return NextResponse.json(
      { error: 'status phải là queued | rendering | done | failed.' },
      { status: 400 },
    );
  }

  const patch: Partial<import('@/lib/types').TaskRecord> = { status };

  if (typeof body.videoUrl === 'string' && body.videoUrl.trim()) {
    patch.videoUrl = body.videoUrl.trim();
  }
  if (typeof body.thumbnailUrl === 'string' && body.thumbnailUrl.trim()) {
    patch.thumbnailUrl = body.thumbnailUrl.trim();
  }

  if (status === 'done') {
    if (!patch.videoUrl) {
      patch.status = 'failed';
      patch.error = 'Workflow báo hoàn thành nhưng không có videoUrl.';
    } else {
      patch.error = undefined;
    }
  } else if (status === 'failed') {
    patch.error =
      typeof body.error === 'string' && body.error.trim()
        ? body.error.slice(0, 2000)
        : 'Task render thất bại.';
  } else {
    patch.error = undefined;
  }

  const updated = await updateTask(params.id, patch);
  if (!updated) {
    return NextResponse.json({ error: 'Không tìm thấy task.' }, { status: 404 });
  }
  return NextResponse.json(updated);
}
