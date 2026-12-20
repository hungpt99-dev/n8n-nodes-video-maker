'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { TaskRecord } from '@/lib/types';
import { isTerminal } from '@/lib/utils';
import TaskForm from './TaskForm';
import TaskList from './TaskList';
import VideoPreview from './VideoPreview';
import BatchUpload from './BatchUpload';
import { Alert, Badge, Button, Spinner } from './ui';

type Health = {
  store: string;
  n8nConfigured: boolean;
  ttsProvider: string;
  authEnabled: boolean;
  ffmpegAvailable: boolean;
};

export default function AdminApp() {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const inFlight = useRef(new Set<string>());
  const selectedRef = useRef<string | null>(null);
  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => setToast({ message, type }),
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const updateTask = useCallback((id: string, patch: Partial<TaskRecord>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const patchSelected = useCallback(
    (patch: Partial<TaskRecord>) => {
      const id = selectedRef.current;
      if (id) updateTask(id, patch);
    },
    [updateTask],
  );

  const refreshOne = useCallback(
    async (id: string) => {
      if (inFlight.current.has(id)) return;
      inFlight.current.add(id);
      try {
        const res = await fetch(`/api/task/${id}`, { cache: 'no-store' });
        if (res.status === 401) {
          window.location.href = '/login?next=/';
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as TaskRecord;
        updateTask(id, data);
      } catch {
        // transient network error; next tick retries
      } finally {
        inFlight.current.delete(id);
      }
    },
    [updateTask],
  );

  const loadList = useCallback(async () => {
    try {
      const res = await fetch('/api/task?limit=50', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.href = '/login?next=/';
        return;
      }
      if (!res.ok) throw new Error('Không tải được danh sách task.');
      const data = (await res.json()) as { tasks: TaskRecord[] };
      const list = data.tasks || [];
      setTasks(list);
      setSelectedId((prev) =>
        prev && list.some((t) => t.id === prev) ? prev : list[0]?.id ?? null,
      );
      setBanner(null);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không tải được danh sách task.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((h: Health | null) => setHealth(h))
      .catch(() => undefined);
  }, [loadList]);

  const activeKey = tasks
    .filter((t) => !isTerminal(t.status))
    .map((t) => t.id)
    .join(',');

  useEffect(() => {
    if (!activeKey) return;
    const ids = activeKey.split(',');
    const id = setInterval(() => {
      ids.forEach((i) => void refreshOne(i));
    }, 3000);
    return () => clearInterval(id);
  }, [activeKey, refreshOne]);

  const handleCreated = useCallback((task: TaskRecord) => {
    setTasks((prev) => [task, ...prev.filter((t) => t.id !== task.id)].slice(0, 100));
    setSelectedId(task.id);
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const active = tasks.filter((t) => !isTerminal(t.status));
      await Promise.all(active.map((t) => refreshOne(t.id)));
      await loadList();
    } finally {
      setRefreshing(false);
    }
  }, [tasks, refreshOne, loadList]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.href = '/login';
    }
  };

  const selected = tasks.find((t) => t.id === selectedId) || null;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              VM
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight">Video Maker Admin</h1>
              <p className="text-xs text-slate-500">
                n8n + Video Maker · giao diện quản trị tiếng Việt
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {health ? (
              <Badge className="bg-slate-100 text-slate-600 ring-slate-200">
                N8N: {health.n8nConfigured ? 'on' : 'off'} · {health.store}
                {health.ttsProvider && health.ttsProvider !== 'none'
                  ? ` · TTS ${health.ttsProvider}`
                  : ''}
              </Badge>
            ) : null}
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5">
        {banner ? (
          <div className="mb-4">
            <Alert tone="error">{banner}</Alert>
          </div>
        ) : null}

        {health && !health.n8nConfigured ? (
          <div className="mb-4">
            <Alert tone="info">
              Chưa cấu hình N8N_WEBHOOK_URL. Task sẽ được tạo nhưng gửi đến n8n sẽ
              thất bại — thêm biến môi trường rồi khởi động lại server.
            </Alert>
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
          <div className="min-w-0 space-y-4">
            <TaskForm onCreated={handleCreated} notify={notify} />
            <BatchUpload onCreated={handleCreated} notify={notify} />
          </div>

          <aside className="lg:sticky lg:top-4">
            {loading ? (
              <div className="flex items-center gap-2 rounded-xl bg-white p-5 text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
                <Spinner /> Đang tải task…
              </div>
            ) : (
              <TaskList
                tasks={tasks}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onRefresh={() => void refreshAll()}
                refreshing={refreshing}
                onNotify={notify}
              />
            )}
          </aside>
        </div>

        <footer className="mt-6 text-center text-[11px] text-slate-400">
          Giao diện chỉ gửi/hiển thị task. Render, FFmpeg và TTS (nếu chạy trong n8n) xử lý
          trên server n8n. Status được lưu tại {health?.store ?? 'store'} để sống sót khi
          n8n restart.
        </footer>
      </main>

      {selected ? (
        <VideoPreview
          task={selected}
          onClose={() => setSelectedId(null)}
          onUpdate={patchSelected}
          notify={notify}
        />
      ) : null}

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4">
          <div
            role="status"
            className={`pointer-events-auto max-w-md rounded-lg px-4 py-2 text-sm text-white shadow-lg ${
              toast.type === 'error'
                ? 'bg-rose-600'
                : toast.type === 'info'
                  ? 'bg-slate-800'
                  : 'bg-emerald-600'
            }`}
          >
            {toast.message}
          </div>
        </div>
      ) : null}
    </div>
  );
}
