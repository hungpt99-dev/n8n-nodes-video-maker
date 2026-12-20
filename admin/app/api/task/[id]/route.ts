import { NextResponse } from 'next/server';
import { getTask, updateTask } from '@/lib/store';
import { getVideoStatus, N8nError } from '@/lib/n8n';
import type { TaskRecord, TaskStatus } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isTerminal(status: TaskStatus): boolean {
  return status === 'done' || status === 'failed';
}

export async function GET(
  req: Request,
  { params }: { params: { id: string } },
) {
  const task = await getTask(params.id);
  if (!task) {
    return NextResponse.json({ error: 'Không tìm thấy task.' }, { status: 404 });
  }

  const refresh = new URL(req.url).searchParams.get('refresh') === '1';

  // Completed/failed records are served from the store immediately, so the
  // UI keeps working (and the video stays downloadable) when n8n is down.
  if (isTerminal(task.status) && !refresh) {
    return NextResponse.json({
      ...task,
      source: 'store' as const,
      n8nReachable: true,
    });
  }

  if (!task.n8nTaskId) {
    return NextResponse.json({
      ...task,
      source: 'store' as const,
      n8nReachable: false,
      n8nError: 'Task chưa được gửi lên n8n hoặc n8n không trả về taskId.',
    });
  }

  try {
    const status = await getVideoStatus(task.n8nTaskId);
    const patch: Partial<TaskRecord> = {
      status: status.status,
      n8nReachable: true,
    };

    if (status.videoUrl) patch.videoUrl = status.videoUrl;

    if (status.status === 'done') {
      if (!status.videoUrl) {
        patch.status = 'failed';
        patch.error =
          status.error || 'n8n báo hoàn thành nhưng không có videoUrl.';
      } else {
        patch.error = undefined;
      }
    } else if (status.status === 'failed') {
      patch.error = status.error || 'Task render thất bại trên n8n.';
    } else {
      patch.error = undefined;
    }

    const updated = await updateTask(task.id, patch);
    return NextResponse.json({
      ...updated,
      source: 'n8n' as const,
      n8nReachable: true,
    });
  } catch (err) {
    const message =
      err instanceof N8nError
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Không thể đọc trạng thái từ n8n.';

    const updated = await updateTask(task.id, { n8nReachable: false }).catch(() => task);

    // Keep the record in the UI even when n8n is down or lost the task:
    // the store is the source of truth for this admin instance.
    return NextResponse.json({
      ...updated,
      source: 'store' as const,
      n8nReachable: false,
      n8nError: message,
    });
  }
}
