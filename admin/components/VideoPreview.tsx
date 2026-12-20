'use client';

import { useCallback, useEffect, useState } from 'react';
import type { TaskRecord } from '@/lib/types';
import { affiliateLinks, buildDescription } from '@/lib/description';
import {
  copyText,
  formatViDate,
  shortId,
} from '@/lib/utils';
import {
  Alert,
  Button,
  Input,
  Modal,
  Select,
  Spinner,
  Textarea,
} from './ui';

export default function VideoPreview({
  task,
  onClose,
  onUpdate,
  notify,
}: {
  task: TaskRecord;
  onClose: () => void;
  onUpdate: (patch: Partial<TaskRecord>) => void;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [publishOpen, setPublishOpen] = useState(false);
  const [thumbUrl, setThumbUrl] = useState<string | null>(task.thumbnailUrl || null);
  const [thumbError, setThumbError] = useState<string | null>(null);
  const [thumbBusy, setThumbBusy] = useState(false);
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'self'>('public');
  const [scheduleTime, setScheduleTime] = useState('');
  const [description, setDescription] = useState(() => buildDescription(task));
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishOk, setPublishOk] = useState(false);

  const onUpdateStable = useCallback((next: TaskRecord) => onUpdate(next), [onUpdate]);

  useEffect(() => {
    setDescription(buildDescription(task));
    setThumbUrl(task.thumbnailUrl || null);
    setPublishError(null);
    setPublishOk(false);
    // Reset only when a different task is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id]);

  // Poll while this task is still rendering, so the modal stays live.
  useEffect(() => {
    if (task.status === 'done' || task.status === 'failed') return;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/task/${task.id}`, { cache: 'no-store' });
        if (res.ok) onUpdateStable(await res.json());
      } catch {
        // ignore transient network errors; the list polls too
      }
    }, 3000);
    return () => clearInterval(id);
  }, [task.id, task.status, onUpdateStable]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function makeThumbnail() {
    setThumbBusy(true);
    setThumbError(null);
    try {
      const res = await fetch(`/api/task/${task.id}/thumbnail`, { cache: 'no-store' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `Không tạo được ảnh bìa (${res.status}).`);
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      if (thumbUrl?.startsWith('blob:')) URL.revokeObjectURL(thumbUrl);
      setThumbUrl(objectUrl);
      onUpdate({ thumbnailUrl: `/api/task/${task.id}/thumbnail` });
    } catch (err) {
      setThumbError(err instanceof Error ? err.message : 'Không tạo được ảnh bìa.');
    } finally {
      setThumbBusy(false);
    }
  }

  async function copyVideoLink() {
    if (!task.videoUrl) return;
    const ok = await copyText(task.videoUrl);
    notify(ok ? 'Đã sao chép link video.' : 'Không sao chép được được; hãy copy thủ công.', ok ? 'success' : 'error');
  }

  async function copyAffiliateLinks() {
    const links = affiliateLinks(task);
    if (links.length === 0) {
      notify('Task này chưa có link affiliate.', 'info');
      return;
    }
    const ok = await copyText(links.join('\n'));
    notify(
      ok ? `Đã sao chép ${links.length} link affiliate.` : 'Không sao chép được link.',
      ok ? 'success' : 'error',
    );
  }

  async function sendPublish() {
    setPublishBusy(true);
    setPublishError(null);
    setPublishOk(false);
    try {
      const res = await fetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId: task.id,
          description,
          privacy,
          scheduleTime: scheduleTime || null,
          platform: 'tiktok',
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || `Publish thất bại (${res.status}).`);

      onUpdate({
        publish: {
          platform: 'tiktok',
          status: 'queued',
          at: new Date().toISOString(),
          result: data.result,
        },
      });
      setPublishOk(true);
      setPublishOpen(false);
      notify('Đã gửi lệnh publish tới n8n.');
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Không publish được.');
    } finally {
      setPublishBusy(false);
    }
  }

  const links = affiliateLinks(task);
  const terminal = task.status === 'done' || task.status === 'failed';

  return (
    <Modal open onClose={onClose} title={`Video ${shortId(task.id)}`}>
      <div className="space-y-4">
        {task.error ? <Alert tone="error">{task.error}</Alert> : null}

        {task.videoUrl ? (
          <video
            src={`/api/task/${task.id}/video`}
            controls
            playsInline
            preload="metadata"
            className="max-h-[70vh] w-full rounded-lg bg-black"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-14 text-center text-sm text-slate-200">
            {task.status === 'failed' ? (
              <>
                <p>Video không khả dụng vì task thất bại.</p>
                <p className="text-xs text-slate-400">Xem thông báo lỗi ở trên.</p>
              </>
            ) : (
              <>
                <Spinner className="h-6 w-6 text-brand-300" />
                <p>
                  {task.status === 'queued' ? 'Đang trong hàng đợi' : 'Đang tạo video'}…
                </p>
                <p className="text-xs text-slate-400">
                  Cửa sổ tự refresh mỗi 3 giây khi có cập nhật.
                </p>
              </>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 ring-1 ring-slate-200">
            <p className="font-medium text-slate-800">Thông tin</p>
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
              <dt>Sản phẩm</dt>
              <dd className="text-right">{task.products.length}</dd>
              <dt>Tỉ lệ</dt>
              <dd className="text-right">{task.options.aspectRatio}</dd>
              <dt>Mỗi ảnh</dt>
              <dd className="text-right">{task.options.defaultImageDuration}s</dd>
              <dt>Đầu ra</dt>
              <dd className="text-right">
                {task.options.outputFormat} · {task.options.quality}
              </dd>
              <dt>Audio</dt>
              <dd className="text-right">{task.options.audioUrl ? 'Có' : 'Không'}</dd>
              <dt>Tạo lúc</dt>
              <dd className="text-right">{formatViDate(task.createdAt)}</dd>
            </dl>
            {task.n8nTaskId ? (
              <p className="mt-2 truncate font-mono text-[11px] text-slate-400">
                n8n: {task.n8nTaskId}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            {task.videoUrl ? (
              <>
                <a
                  href={`/api/task/${task.id}/video`}
                  download={`video-${task.id.slice(0, 8)}.mp4`}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700"
                >
                  Tải video xuống
                </a>
                <Button variant="secondary" onClick={copyVideoLink}>
                  Sao chép link video
                </Button>
              </>
            ) : null}

            <Button
              variant="secondary"
              onClick={makeThumbnail}
              disabled={!task.videoUrl || thumbBusy}
            >
              {thumbBusy ? <Spinner /> : null}
              {thumbUrl ? 'Tạo lại ảnh bìa' : 'Tạo ảnh bìa'}
            </Button>

            <Button
              variant="success"
              onClick={() => setPublishOpen((v) => !v)}
              disabled={!task.videoUrl}
            >
              {publishOpen ? 'Đóng publish' : 'Công bố TikTok'}
            </Button>
          </div>
        </div>

        {thumbError ? <Alert tone="error">{thumbError}</Alert> : null}

        {thumbUrl ? (
          <div className="overflow-hidden rounded-lg ring-1 ring-slate-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={thumbUrl}
              alt="Ảnh bìa của video"
              className="max-h-56 w-full object-cover"
            />
          </div>
        ) : null}

        <div className="rounded-lg ring-1 ring-slate-200">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
            <p className="text-sm font-medium text-slate-800">Sản phẩm & link affiliate</p>
            <Button variant="ghost" size="sm" onClick={copyAffiliateLinks} disabled={links.length === 0}>
              Copy links
            </Button>
          </div>
          <ul className="divide-y divide-slate-100">
            {task.products.map((p, i) => (
              <li key={`${p.name}-${i}`} className="flex flex-col gap-0.5 px-3 py-2 text-xs sm:flex-row sm:items-baseline sm:gap-2">
                <span className="font-medium text-slate-800">
                  {i + 1}. {p.name}
                </span>
                {p.productLink ? (
                  <a
                    href={p.productLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-brand-700 hover:underline"
                  >
                    {p.productLink}
                  </a>
                ) : (
                  <span className="text-slate-400">Không có link</span>
                )}
              </li>
            ))}
          </ul>
        </div>

        {task.publish ? (
          <p className="text-xs text-slate-500">
            Publish lần trước: {task.publish.status} · {formatViDate(task.publish.at)}
          </p>
        ) : null}

        <details>
          <summary className="cursor-pointer text-xs font-medium text-slate-600 hover:text-slate-800">
            Xem mô tả đầy đủ (dùng cho TikTok/Buffer)
          </summary>
          <Textarea
            rows={6}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-2 font-mono text-xs"
            aria-label="Mô tả video"
          />
        </details>

        {publishOpen ? (
          <div className="space-y-2 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
            <p className="text-sm font-medium text-slate-800">Gửi tới TikTok qua n8n</p>
            <p className="text-xs text-slate-500">
              Cần webhook <code>/webhook/publish</code> trong workflow n8n (TikTok/Buffer).
            </p>
            <label className="block text-xs font-medium text-slate-700" htmlFor="privacy">
              Quyền công khai
            </label>
            <Select
              id="privacy"
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as typeof privacy)}
            >
              <option value="public">Public</option>
              <option value="friends">Friends</option>
              <option value="self">Chỉ mình tôi</option>
            </Select>

            <label className="block text-xs font-medium text-slate-700" htmlFor="schedule">
              Hẹn giờ (tuỳ chọn)
            </label>
            <Input
              id="schedule"
              type="datetime-local"
              value={scheduleTime}
              onChange={(e) => setScheduleTime(e.target.value)}
            />

            {publishError ? <Alert tone="error">{publishError}</Alert> : null}
            {publishOk ? <Alert tone="success">Đã gửi lệnh publish thành công.</Alert> : null}

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={sendPublish}
                disabled={publishBusy || !description.trim()}
              >
                {publishBusy ? (
                  <>
                    <Spinner /> Đang gửi…
                  </>
                ) : (
                  'Gửi publish'
                )}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPublishOpen(false)}>
                Hủy
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex justify-end border-t border-slate-100 pt-3">
          <Button variant="ghost" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </Modal>
  );
}
