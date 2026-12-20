'use client';

import type { TaskRecord } from '@/lib/types';
import {
  cn,
  downloadUrl,
  formatViDate,
  isTerminal,
  shortId,
  statusClasses,
  statusLabel,
} from '@/lib/utils';
import { Button, Badge, CardTitle, EmptyState, Spinner } from './ui';

export default function TaskList({
  tasks,
  selectedId,
  onSelect,
  onRefresh,
  refreshing,
  onNotify,
}: {
  tasks: TaskRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const done = tasks.filter((t) => t.status === 'done').length;
  const failed = tasks.filter((t) => t.status === 'failed').length;

  return (
    <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
      <CardTitle
        description={`${tasks.length} task gần nhất · ${done} xong · ${failed} lỗi`}
        action={
          <Button variant="secondary" size="sm" onClick={onRefresh} disabled={refreshing}>
            {refreshing ? <Spinner /> : 'Làm mới'}
          </Button>
        }
      >
        Tác vụ
      </CardTitle>

      {tasks.length === 0 ? (
        <EmptyState title="Chưa có tác vụ nào">
          Tạo video đầu tiên bằng form ở khung bên trái.
        </EmptyState>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2 font-medium">Task</th>
                  <th className="px-2 py-2 font-medium">Thời gian</th>
                  <th className="px-2 py-2 font-medium">Nội dung</th>
                  <th className="px-2 py-2 font-medium">Trạng thái</th>
                  <th className="px-2 py-2 font-medium">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((t) => (
                  <tr
                    key={t.id}
                    className={cn(
                      'align-top',
                      t.id === selectedId ? 'bg-brand-50/70' : '',
                    )}
                  >
                    <td className="px-2 py-3">
                      <button
                        type="button"
                        onClick={() => onSelect(t.id)}
                        className="font-mono text-xs font-medium text-brand-700 hover:underline"
                        title={t.id}
                      >
                        {shortId(t.id, 10)}
                      </button>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {t.products.length} sản phẩm
                      </p>
                    </td>
                    <td className="px-2 py-3 text-xs text-slate-600">
                      {formatViDate(t.createdAt)}
                    </td>
                    <td className="px-2 py-3 text-xs text-slate-600">
                      <p className="max-w-[220px] truncate">
                        {t.options.aspectRatio} · {t.options.defaultImageDuration}s/ảnh
                      </p>
                      {t.topic ? (
                        <p className="mt-0.5 max-w-[220px] truncate text-slate-400">{t.topic}</p>
                      ) : null}
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Badge className={statusClasses(t.status)}>
                          {t.status === 'rendering' ? <Spinner className="h-3 w-3" /> : null}
                          {statusLabel(t.status)}
                        </Badge>
                        {!isTerminal(t.status) && t.n8nReachable === false ? (
                          <span className="text-[11px] text-amber-700">
                            n8n chưa phản hồi (lưu trữ)
                          </span>
                        ) : null}
                        {t.status === 'failed' && t.error ? (
                          <span
                            className="max-w-[220px] text-[11px] text-rose-700"
                            title={t.error}
                          >
                            {t.error.length > 90 ? `${t.error.slice(0, 90)}…` : t.error}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <Button variant="secondary" size="sm" onClick={() => onSelect(t.id)}>
                          Xem
                        </Button>
                        {t.videoUrl ? (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                downloadUrl(
                                  `/api/task/${t.id}/video`,
                                  `video-${t.id.slice(0, 8)}.mp4`,
                                )
                              }
                              title="Tải video xuống"
                            >
                              Tải
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                void navigator.clipboard.writeText(t.videoUrl!).then(() =>
                                  onNotify('Đã sao chép link video.', 'success'),
                                );
                              }}
                              title="Sao chép link video"
                            >
                              Copy
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {tasks.map((t) => (
              <div
                key={t.id}
                className={cn(
                  'rounded-lg p-3 ring-1 ring-slate-200',
                  t.id === selectedId ? 'bg-brand-50/70 ring-brand-200' : '',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelect(t.id)}
                      className="font-mono text-xs font-medium text-brand-700 hover:underline"
                      title={t.id}
                    >
                      {shortId(t.id, 10)}
                    </button>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {t.products.length} sản phẩm · {t.options.aspectRatio} ·{' '}
                      {formatViDate(t.createdAt)}
                    </p>
                  </div>
                  <Badge className={statusClasses(t.status)}>{statusLabel(t.status)}</Badge>
                </div>

                {t.topic ? (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{t.topic}</p>
                ) : null}

                {t.status === 'failed' && t.error ? (
                  <p className="mt-1 break-words text-[11px] text-rose-700">{t.error}</p>
                ) : null}

                {!isTerminal(t.status) && t.n8nReachable === false ? (
                  <p className="mt-1 text-[11px] text-amber-700">
                    n8n chưa phản hồi — đang dùng trạng thái lưu trữ.
                  </p>
                ) : null}

                <div className="mt-2 flex flex-wrap gap-1">
                  <Button size="sm" variant="secondary" onClick={() => onSelect(t.id)}>
                    Xem / chi tiết
                  </Button>
                  {t.videoUrl ? (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          downloadUrl(
                            `/api/task/${t.id}/video`,
                            `video-${t.id.slice(0, 8)}.mp4`,
                          )
                        }
                      >
                        Tải xuống
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void navigator.clipboard.writeText(t.videoUrl!).then(() =>
                            onNotify('Đã sao chép link video.', 'success'),
                          )
                        }
                      >
                        Copy link
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="mt-3 text-[11px] text-slate-400">
        Tự động kiểm tra trạng thái mỗi 3 giây với các task chưa xong.
      </p>

    </section>
  );
}
