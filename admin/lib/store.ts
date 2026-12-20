import type { TaskRecord, TaskOptions, TaskStatus } from './types';

export type StoreDriver = 'file' | 'supabase';

export function storeDriver(): StoreDriver {
  const explicit = (process.env.STORE_DRIVER || '').toLowerCase();
  if (explicit === 'supabase' || explicit === 'file') return explicit;
  return process.env.SUPABASE_URL ? 'supabase' : 'file';
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/* ------------------------------------------------------------------ */
/* File store (default; ideal for self-hosted / VPS / npm run dev)      */
/* ------------------------------------------------------------------ */

const FILE_PATH =
  process.env.STORE_PATH || `${process.cwd()}/.data/tasks.json`;

let writeChain: Promise<unknown> = Promise.resolve();

function serialize<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readAllFile(): Promise<TaskRecord[]> {
  try {
    const fs = await import('fs/promises');
    const raw = await fs.readFile(FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TaskRecord[]) : [];
  } catch {
    return [];
  }
}

async function writeAllFile(tasks: TaskRecord[]): Promise<void> {
  const fs = await import('fs/promises');
  const path = await import('path');
  await fs.mkdir(path.dirname(FILE_PATH), { recursive: true });
  const tmp = `${FILE_PATH}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(tasks, null, 2), 'utf8');
  await fs.rename(tmp, FILE_PATH);
}

/* ------------------------------------------------------------------ */
/* Supabase store (Vercel / serverless)                                 */
/* Table: video_tasks(id text pk, data jsonb, status text,              */
/*                   created_at timestamptz, updated_at timestamptz)   */
/* ------------------------------------------------------------------ */

async function sbHeaders(extra: Record<string, string> = {}): Promise<HeadersInit> {
  return {
    apikey: process.env.SUPABASE_SERVICE_ROLE_KEY as string,
    Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function sbGet(id: string): Promise<TaskRecord | null> {
  const url = `${process.env.SUPABASE_URL}/rest/v1/video_tasks?id=eq.${encodeURIComponent(
    id,
  )}&select=data&limit=1`;
  const res = await fetch(url, { headers: await sbHeaders() });
  if (!res.ok) throw new Error(`Supabase read failed (${res.status})`);
  const rows = (await res.json()) as Array<{ data: TaskRecord }>;
  return rows[0]?.data ?? null;
}

async function sbList(limit: number): Promise<TaskRecord[]> {
  const url = `${process.env.SUPABASE_URL}/rest/v1/video_tasks?select=data&order=created_at.desc&limit=${Math.max(
    1,
    Math.min(100, limit),
  )}`;
  const res = await fetch(url, { headers: await sbHeaders() });
  if (!res.ok) throw new Error(`Supabase list failed (${res.status})`);
  const rows = (await res.json()) as Array<{ data: TaskRecord }>;
  return rows.map((r) => r.data);
}

async function sbUpsert(task: TaskRecord): Promise<TaskRecord> {
  const url = `${process.env.SUPABASE_URL}/rest/v1/video_tasks?on_conflict=id`;
  const res = await fetch(url, {
    method: 'POST',
    headers: await sbHeaders({ Prefer: 'resolution=merge,return=representation' }),
    body: JSON.stringify({
      id: task.id,
      data: task,
      status: task.status,
      created_at: task.createdAt,
      updated_at: task.updatedAt,
    }),
  });
  if (!res.ok) throw new Error(`Supabase write failed (${res.status})`);
  return task;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

async function withStore<T>(fn: (driver: StoreDriver) => Promise<T>): Promise<T> {
  return fn(storeDriver());
}

export async function getTask(id: string): Promise<TaskRecord | null> {
  return withStore(async (driver) => {
    if (driver === 'supabase') {
      if (!isSupabaseConfigured()) throw new Error('STORE_DRIVER=supabase but env missing');
      return sbGet(id);
    }
    const tasks = await readAllFile();
    return tasks.find((t) => t.id === id) ?? null;
  });
}

export async function listTasks(limit = 30): Promise<TaskRecord[]> {
  return withStore(async (driver) => {
    const take = Math.max(1, Math.min(100, limit));
    if (driver === 'supabase') {
      if (!isSupabaseConfigured()) throw new Error('STORE_DRIVER=supabase but env missing');
      return sbList(take);
    }
    const tasks = await readAllFile();
    return tasks
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, take);
  });
}

export async function createTask(task: TaskRecord): Promise<TaskRecord> {
  return withStore(async (driver) => {
    if (driver === 'supabase') {
      if (!isSupabaseConfigured()) throw new Error('STORE_DRIVER=supabase but env missing');
      return sbUpsert(task);
    }
    return serialize(async () => {
      const tasks = await readAllFile();
      const existing = tasks.findIndex((t) => t.id === task.id);
      if (existing >= 0) tasks[existing] = task;
      else tasks.unshift(task);
      await writeAllFile(tasks);
      return task;
    });
  });
}

export async function updateTask(
  id: string,
  patch: Partial<TaskRecord>,
): Promise<TaskRecord | null> {
  return withStore(async (driver) => {
    if (driver === 'supabase') {
      if (!isSupabaseConfigured()) throw new Error('STORE_DRIVER=supabase but env missing');
      const current = await sbGet(id);
      if (!current) return null;
      const next: TaskRecord = {
        ...current,
        ...patch,
        id,
        updatedAt: new Date().toISOString(),
      };
      await sbUpsert(next);
      return next;
    }
    return serialize(async () => {
      const tasks = await readAllFile();
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx < 0) return null;
      const next: TaskRecord = {
        ...tasks[idx],
        ...patch,
        id,
        updatedAt: new Date().toISOString(),
      };
      tasks[idx] = next;
      await writeAllFile(tasks);
      return next;
    });
  });
}

export function normalizeOptions(input: {
  aspectRatio: TaskOptions['aspectRatio'];
  kenBurns: boolean;
  audioUrl?: string | null;
  defaultImageDuration?: number;
  transitionDuration?: number;
  outputFormat?: TaskOptions['outputFormat'];
  quality?: TaskOptions['quality'];
  fps?: number;
  watermark?: Partial<TaskOptions['watermark']>;
  textOverlay?: Partial<TaskOptions['textOverlay']>;
  order?: TaskOptions['order'];
}): TaskOptions {
  const topN =
    input.order?.topN === null || input.order?.topN === undefined
      ? null
      : Math.max(1, Math.min(50, Math.trunc(Number(input.order.topN)) || 1));

  return {
    aspectRatio: input.aspectRatio,
    kenBurns: Boolean(input.kenBurns),
    audioUrl: input.audioUrl || null,
    defaultImageDuration: clamp(
      Number(input.defaultImageDuration ?? 3),
      0.5,
      120,
      3,
    ),
    transitionDuration: clamp(
      Number(input.transitionDuration ?? 0.5),
      0.1,
      10,
      0.5,
    ),
    outputFormat: input.outputFormat ?? 'mp4-h264',
    quality: input.quality ?? 'medium',
    fps: clamp(Number(input.fps ?? 30), 1, 60, 30),
    watermark: {
      enabled: Boolean(input.watermark?.enabled),
      url: input.watermark?.url || undefined,
      position: input.watermark?.position ?? 'bottom-right',
      opacity: clamp(Number(input.watermark?.opacity ?? 0.8), 0.1, 1, 0.8),
      scale: clamp(Number(input.watermark?.scale ?? 20), 1, 100, 20),
    },
    textOverlay: {
      enabled: Boolean(input.textOverlay?.enabled),
      text: input.textOverlay?.text || undefined,
      fontSize: clamp(Number(input.textOverlay?.fontSize ?? 48), 8, 200, 48),
      fontColor: input.textOverlay?.fontColor ?? '#ffffff',
      position: input.textOverlay?.position ?? 'bottom-center',
    },
    order: { topN, sortBy: input.order?.sortBy ?? 'input' },
  };
}

export function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function newTaskId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `t_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultOptions(): TaskOptions {
  return {
    aspectRatio: '9:16',
    kenBurns: false,
    audioUrl: null,
    defaultImageDuration: 3,
    transitionDuration: 0.5,
    outputFormat: 'mp4-h264',
    quality: 'medium',
    fps: 30,
    watermark: {
      enabled: false,
      position: 'bottom-right',
      opacity: 0.8,
      scale: 20,
    },
    textOverlay: {
      enabled: false,
      fontSize: 48,
      fontColor: '#ffffff',
      position: 'bottom-center',
    },
    order: { topN: null, sortBy: 'input' },
  };
}

export function statusFromN8n(raw: unknown): TaskStatus {
  const value = String(raw ?? '').toLowerCase();
  if (['done', 'completed', 'success', 'succeeded', 'finished'].includes(value)) return 'done';
  if (['failed', 'failure', 'error', 'errors'].includes(value)) return 'failed';
  if (['rendering', 'render', 'running', 'processing', 'progress'].includes(value)) return 'rendering';
  return 'queued';
}

export function extractVideoUrl(payload: any): string | undefined {
  const candidates = [
    payload?.videoUrl,
    payload?.video_url,
    payload?.url,
    payload?.output?.videoUrl,
    payload?.result?.videoUrl,
    payload?.data?.videoUrl,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && /^https?:\/\//i.test(c)) return c;
  }
  return undefined;
}

export function extractError(payload: any): string | undefined {
  const candidates = [
    payload?.error,
    payload?.errorMessage,
    payload?.message,
    payload?.result?.error,
    payload?.data?.error,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c;
  }
  return undefined;
}
