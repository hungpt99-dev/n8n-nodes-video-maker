import {
  extractError,
  extractVideoUrl,
  statusFromN8n,
} from './store';
import type { TaskStatus } from './types';

export class N8nError extends Error {
  status?: number;
  detail?: string;

  constructor(message: string, status?: number, detail?: string) {
    super(message);
    this.name = 'N8nError';
    this.status = status;
    this.detail = detail;
  }
}

function baseUrl(): string {
  const raw = process.env.N8N_WEBHOOK_URL?.trim().replace(/\/+$/, '');
  if (!raw) {
    throw new N8nError(
      'Chưa cấu hình N8N_WEBHOOK_URL. Thêm biến môi trường N8N_WEBHOOK_URL rồi khởi động lại.',
    );
  }
  return raw;
}

async function n8nRequest(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<any> {
  const { timeoutMs = 30_000, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      ...rest,
      // Never serve a stale status from the Next data cache.
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'Content-Type': 'application/json',
        ...(rest.headers || {}),
      },
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new N8nError(
      `Không kết nối được n8n (${baseUrl()}): ${reason}`,
      undefined,
      reason,
    );
  }

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const msg =
      (json && (json.message || json.error || json.errorMessage)) ||
      `n8n trả về HTTP ${res.status}`;
    throw new N8nError(
      typeof msg === 'string' ? msg : String(msg),
      res.status,
      text.slice(0, 500),
    );
  }

  if (!json) {
    throw new N8nError(
      'n8n trả về nội dung không phải JSON. Kiểm tra URL webhook và cài đặt Response Mode.',
      res.status,
      text.slice(0, 500),
    );
  }

  return json;
}

export interface CreateTaskResult {
  taskId: string;
  raw: any;
}

export async function createVideoTask(payload: unknown): Promise<CreateTaskResult> {
  const json = await n8nRequest('/webhook/video-create', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 20_000,
  });

  const taskId = json?.taskId ?? json?.task_id ?? json?.id;
  if (typeof taskId !== 'string' || !taskId.trim()) {
    throw new N8nError(
      'n8n không trả về taskId. Kiểm tra webhook video-create có Respond With: JSON và node cuối trả { "taskId": "..." }.',
      undefined,
      JSON.stringify(json).slice(0, 500),
    );
  }

  return { taskId, raw: json };
}

export interface StatusResult {
  status: TaskStatus;
  videoUrl?: string;
  error?: string;
  raw: any;
}

export async function getVideoStatus(taskId: string): Promise<StatusResult> {
  const json = await n8nRequest(
    `/webhook/video-status?taskId=${encodeURIComponent(taskId)}`,
    { method: 'GET', timeoutMs: 15_000 },
  );

  const rawStatus =
    json?.status?.state ?? json?.state ?? json?.status ?? json?.task?.status;
  const status = statusFromN8n(rawStatus);

  let videoUrl = extractVideoUrl(json);
  let error = extractError(json);

  if (status === 'done' && !videoUrl) {
    error = error || 'n8n báo hoàn thành nhưng không có videoUrl.';
  }
  if (status === 'failed' && !error) {
    error = extractError(json?.result) || 'n8n báo task thất bại.';
  }

  return { status, videoUrl, error, raw: json };
}

export async function publishVideo(payload: unknown): Promise<any> {
  return n8nRequest('/webhook/publish', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 30_000,
  });
}
