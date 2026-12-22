'use client';

import type { TaskRecord } from '@/lib/types';
import {
  cn,
  downloadUrl,
  formatDate,
  isTerminal,
  shortId,
  statusClasses,
  statusLabel,
} from '@/lib/utils';
import { getTranslator } from '@/lib/i18n';
import { Button, Badge, CardTitle, EmptyState, Spinner } from './ui';

export default function TaskList({
  tasks,
  selectedId,
  onSelect,
  onRefresh,
  refreshing,
  onNotify,
  locale,
  intlLocale,
}: {
  tasks: TaskRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  locale?: string;
  intlLocale?: string;
}) {
  const t = getTranslator(locale);
  const dateLocale = intlLocale ?? locale ?? 'en';
  const done = tasks.filter((task) => task.status === 'done').length;
  const failed = tasks.filter((task) => task.status === 'failed').length;

  return (
    <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
      <CardTitle
        description={t('tasks.subtitle', { total: tasks.length, done, failed })}
        action={
          <Button variant="secondary" size="sm" onClick={onRefresh} disabled={refreshing}>
            {refreshing ? <Spinner /> : t('tasks.refresh')}
          </Button>
        }
      >
        {t('tasks.title')}
      </CardTitle>

      {tasks.length === 0 ? (
        <EmptyState title={t('tasks.emptyTitle')}>{t('tasks.emptyBody')}</EmptyState>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2 font-medium">{t('tasks.colTask')}</th>
                  <th className="px-2 py-2 font-medium">{t('tasks.colTime')}</th>
                  <th className="px-2 py-2 font-medium">{t('tasks.colContent')}</th>
                  <th className="px-2 py-2 font-medium">{t('tasks.colStatus')}</th>
                  <th className="px-2 py-2 font-medium">{t('tasks.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((task) => (
                  <tr
                    key={task.id}
                    className={cn(
                      'align-top',
                      task.id === selectedId ? 'bg-brand-50/70' : '',
                    )}
                  >
                    <td className="px-2 py-3">
                      <button
                        type="button"
                        onClick={() => onSelect(task.id)}
                        className="font-mono text-xs font-medium text-brand-700 hover:underline"
                        title={task.id}
                      >
                        {shortId(task.id, 10)}
                      </button>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {t('tasks.products', { count: task.products.length })}
                      </p>
                    </td>
                    <td className="px-2 py-3 text-xs text-slate-600">
                      {formatDate(task.createdAt, dateLocale)}
                    </td>
                    <td className="px-2 py-3 text-xs text-slate-600">
                      <p className="max-w-[220px] truncate">
                        {task.options.aspectRatio} · {t('tasks.perImage', { seconds: task.options.defaultImageDuration })}
                      </p>
                      {task.topic ? (
                        <p className="mt-0.5 max-w-[220px] truncate text-slate-400">{task.topic}</p>
                      ) : null}
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Badge className={statusClasses(task.status)}>
                          {task.status === 'rendering' ? <Spinner className="h-3 w-3" /> : null}
                          {statusLabel(task.status, t)}
                        </Badge>
                        {!isTerminal(task.status) && task.n8nReachable === false ? (
                          <span className="text-[11px] text-amber-700">
                            {t('tasks.n8nUnreachable')}
                          </span>
                        ) : null}
                        {task.status === 'failed' && task.error ? (
                          <span
                            className="max-w-[220px] text-[11px] text-rose-700"
                            title={task.error}
                          >
                            {task.error.length > 90 ? `${task.error.slice(0, 90)}…` : task.error}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <Button variant="secondary" size="sm" onClick={() => onSelect(task.id)}>
                          {t('tasks.view')}
                        </Button>
                        {task.videoUrl ? (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                downloadUrl(
                                  `/api/task/${task.id}/video`,
                                  `video-${task.id.slice(0, 8)}.mp4`,
                                )
                              }
                              title={t('tasks.download')}
                            >
                              {t('tasks.download')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                void navigator.clipboard.writeText(task.videoUrl!).then(() =>
                                  onNotify(t('tasks.copyLink'), 'success'),
                                );
                              }}
                              title={t('tasks.copy')}
                            >
                              {t('tasks.copy')}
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
            {tasks.map((task) => (
              <div
                key={task.id}
                className={cn(
                  'rounded-lg p-3 ring-1 ring-slate-200',
                  task.id === selectedId ? 'bg-brand-50/70 ring-brand-200' : '',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelect(task.id)}
                      className="font-mono text-xs font-medium text-brand-700 hover:underline"
                      title={task.id}
                    >
                      {shortId(task.id, 10)}
                    </button>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {t('tasks.products', { count: task.products.length })} · {task.options.aspectRatio} ·{' '}
                      {formatDate(task.createdAt, dateLocale)}
                    </p>
                  </div>
                  <Badge className={statusClasses(task.status)}>{statusLabel(task.status, t)}</Badge>
                </div>

                {task.topic ? (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{task.topic}</p>
                ) : null}

                {task.status === 'failed' && task.error ? (
                  <p className="mt-1 break-words text-[11px] text-rose-700">{task.error}</p>
                ) : null}

                {!isTerminal(task.status) && task.n8nReachable === false ? (
                  <p className="mt-1 text-[11px] text-amber-700">
                    {t('tasks.n8nUnreachableMobile')}
                  </p>
                ) : null}

                <div className="mt-2 flex flex-wrap gap-1">
                  <Button size="sm" variant="secondary" onClick={() => onSelect(task.id)}>
                    {t('tasks.viewDetail')}
                  </Button>
                  {task.videoUrl ? (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          downloadUrl(
                            `/api/task/${task.id}/video`,
                            `video-${task.id.slice(0, 8)}.mp4`,
                          )
                        }
                      >
                        {t('tasks.download')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void navigator.clipboard.writeText(task.videoUrl!).then(() =>
                            onNotify(t('tasks.copyLink'), 'success'),
                          )
                        }
                      >
                        {t('tasks.copy')}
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
        {t('tasks.polling')}
      </p>

    </section>
  );
}
