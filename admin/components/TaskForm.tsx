'use client';

import { useEffect, useMemo, useState } from 'react';
import type {
  AspectRatio,
  OutputFormat,
  ProductInput,
  Quality,
  TaskRecord,
} from '@/lib/types';
import { parseProductsText, productsToText } from '@/lib/products';
import { applyOrdering } from '@/lib/products';
import { cn } from '@/lib/utils';
import TtsPanel from './TtsPanel';
import {
  Alert,
  Button,
  Card,
  CardTitle,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
} from './ui';

type SortBy = 'input' | 'name' | 'link';

const SAMPLE = `Áo thun unisex | https://picsum.photos/seed/ao-thun/900/1200 | https://example.com/ao-thun
Giày sneakers | https://picsum.photos/seed/sneakers/900/1200
Túi xách tối giản | https://picsum.photos/seed/tui-xach/900/1200`;

const SORT_LABELS: Record<SortBy, string> = {
  input: 'Theo thứ tự nhập',
  name: 'Tên A–Z',
  link: 'Link A–Z',
};

const TOP_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '0', label: 'Tất cả' },
  { value: '5', label: 'Top 5' },
  { value: '10', label: 'Top 10' },
  { value: '20', label: 'Top 20' },
  { value: '50', label: 'Top 50' },
];

export default function TaskForm({
  onCreated,
  notify,
}: {
  onCreated: (task: TaskRecord) => void;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [productsText, setProductsText] = useState('');
  const [topic, setTopic] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [kenBurns, setKenBurns] = useState(false);
  const [duration, setDuration] = useState(3);
  const [transition, setTransition] = useState(0.5);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('mp4-h264');
  const [quality, setQuality] = useState<Quality>('medium');
  const [fps, setFps] = useState(30);
  const [audioUrl, setAudioUrl] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('input');
  const [topN, setTopN] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [watermark, setWatermark] = useState({
    enabled: false,
    url: '',
    position: 'bottom-right',
    opacity: 0.8,
    scale: 20,
  });
  const [textOverlay, setTextOverlay] = useState({
    enabled: false,
    text: '',
    fontSize: 48,
    fontColor: '#ffffff',
    position: 'bottom-center',
  });

  const parsed = useMemo(() => parseProductsText(productsText), [productsText]);
  const [items, setItems] = useState<ProductInput[]>(parsed.products);

  useEffect(() => {
    setItems(parsed.products);
  }, [parsed.products]);

  const ordered = useMemo(
    () => applyOrdering(items, { topN, sortBy }),
    [items, topN, sortBy],
  );

  const hasErrors = parsed.errors.length > 0;
  const canSubmit = ordered.length > 0 && !hasErrors && !submitting;

  function updateItems(next: ProductInput[]) {
    setItems(next);
    setProductsText(productsToText(next));
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    updateItems(next);
  }

  function remove(index: number) {
    updateItems(items.filter((_, i) => i !== index));
  }

  function loadSample() {
    setProductsText(SAMPLE);
    setTopic('3 sản phẩm mới cho mùa sale — xem ngay!');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (hasErrors) {
      setError('Có dòng chưa hợp lệ. Sửa hoặc xoá các dòng đó trước khi tạo video.');
      return;
    }
    if (ordered.length === 0) {
      setError('Hãy thêm ít nhất 1 sản phẩm theo định dạng: tên | URL ảnh | link affiliate.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          products: ordered,
          topic: topic.trim() || undefined,
          aspectRatio,
          kenBurns,
          audioUrl: audioUrl.trim() || undefined,
          defaultImageDuration: duration,
          transitionDuration: transition,
          outputFormat,
          quality,
          fps,
          watermark: {
            enabled: watermark.enabled,
            url: watermark.url.trim() || undefined,
            position: watermark.position,
            opacity: watermark.opacity,
            scale: watermark.scale,
          },
          textOverlay: {
            enabled: textOverlay.enabled,
            text: textOverlay.text || undefined,
            fontSize: textOverlay.fontSize,
            fontColor: textOverlay.fontColor,
            position: textOverlay.position,
          },
          order: { topN, sortBy },
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        window.location.href = '/login?next=/';
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || `Không tạo được task (${res.status}).`);
      }

      const task: TaskRecord = data.task;
      onCreated(task);
      notify(`Đã tạo task ${task.id.slice(0, 8)} — đang chờ n8n nhận.`, 'success');

      setProductsText('');
      setTopic('');
      setAudioUrl('');
      setItems([]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không gửi được task.';
      setError(message);
      notify(message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card>
        <CardTitle
          description="Mỗi dòng một sản phẩm: tên | URL ảnh | link affiliate (tuỳ chọn)."
          action={
            <Button type="button" variant="ghost" size="sm" onClick={loadSample}>
              Dùng ví dụ
            </Button>
          }
        >
          1. Sản phẩm
        </CardTitle>

        <Textarea
          rows={8}
          value={productsText}
          onChange={(e) => setProductsText(e.target.value)}
          placeholder={'Áo thun unisex | https://example.com/ao-thun.jpg | https://shop.example.com/ao-thun\nGiày sneakers | https://example.com/giay.jpg'}
          className="font-mono text-xs"
          aria-label="Danh sách sản phẩm"
        />

        {hasErrors ? (
          <div className="mt-2">
            <Alert tone="error">
              <ul className="list-disc pl-4">
                {parsed.errors.slice(0, 5).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </Alert>
          </div>
        ) : null}

        {productsText.trim() ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-medium text-slate-800">{items.length} sản phẩm</span>
              <span>·</span>
              <span>{ordered.length} sẽ dùng</span>
              <span className="hidden text-slate-400 sm:inline">
                (kéo/ dùng mũi tên để đổi thứ tự)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-slate-600" htmlFor="sort-by">
                Sắp xếp
              </label>
              <Select
                id="sort-by"
                className="h-8 w-auto text-xs"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
              >
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <label className="text-xs text-slate-600" htmlFor="top-n">
                Lấy
              </label>
              <Select
                id="top-n"
                className="h-8 w-24 text-xs"
                value={topN === null ? '0' : String(topN)}
                onChange={(e) => setTopN(e.target.value === '0' ? null : Number(e.target.value))}
              >
                {TOP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        ) : null}

        {items.length > 0 ? (
          <ul className="mt-3 divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
            {items.map((p, index) => (
              <li key={`${p.name}-${p.imageUrl}-${index}`} className="flex items-start gap-3 px-3 py-2">
                <div className="flex flex-col gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                    aria-label="Đẩy lên trên"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === items.length - 1}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                    aria-label="Đẩy xuống dưới"
                  >
                    ↓
                  </button>
                </div>

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.imageUrl}
                  alt=""
                  loading="lazy"
                  className="h-12 w-16 shrink-0 rounded-md object-cover ring-1 ring-slate-200"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{p.name}</p>
                  <p className="truncate text-xs text-slate-500">{p.imageUrl}</p>
                  {p.productLink ? (
                    <p className="truncate text-xs text-brand-700">Link: {p.productLink}</p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => remove(index)}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Xoá ${p.name}`}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {topN !== null && topN < items.length ? (
          <p className="mt-2 text-xs text-amber-700">
            Chỉ {topN} sản phẩm đầu (sau khi sắp xếp) sẽ được đưa vào video.
          </p>
        ) : null}
      </Card>

      <Card>
        <CardTitle description="Cài đặt cơ bản. Tùy chọn nâng cao nằm bên dưới.">
          2. Cài đặt video
        </CardTitle>

        <div className="space-y-3">
          <Field
            label="Chủ đề / script đọc (tuỳ chọn)"
            hint="Dùng cho mô tả video và giọng đọc TTS nếu bạn bấm tạo MP3."
          >
            <Textarea
              id="topic"
              rows={2}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Mùa sale năm nay — giảm sâu cho các mẫu này!"
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tỉ lệ khung hình" htmlFor="aspect-ratio">
              <Select
                id="aspect-ratio"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
              >
                <option value="9:16">9:16 — dọc (TikTok / Reels)</option>
                <option value="1:1">1:1 — vuông</option>
                <option value="16:9">16:9 — ngang (YouTube)</option>
              </Select>
            </Field>

            <Field label="Thời lượng mỗi ảnh (giây)" htmlFor="duration" hint="defaultImageDuration">
              <Input
                id="duration"
                type="number"
                min={0.5}
                max={120}
                step={0.1}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
              />
            </Field>

            <Field label="Thời gian chuyển cảnh (giây)" htmlFor="transition" hint="transitionDuration">
              <Input
                id="transition"
                type="number"
                min={0.1}
                max={10}
                step={0.1}
                value={transition}
                onChange={(e) => setTransition(Number(e.target.value))}
              />
            </Field>

            <div className="flex items-end">
              <label className="flex w-full cursor-pointer items-start gap-2 rounded-lg border border-slate-200 px-3 py-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  checked={kenBurns}
                  onChange={(e) => setKenBurns(e.target.checked)}
                />
                <span>
                  <span className="block text-sm font-medium text-slate-800">
                    Ken Burns hiệu ứng
                  </span>
                  <span className="block text-xs text-slate-500">
                    Mặc định tắt — ảnh tĩnh.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="text-sm font-medium text-slate-800">Audio / giọng đọc</p>
              <span className="text-xs text-slate-500">Tuỳ chọn</span>
            </div>
            <Field
              label="URL audio (tuỳ chọn)"
              htmlFor="audio-url"
              hint="Nếu để trống, workflow n8n tự xử lý TTS/âm thanh."
            >
              <div className="flex gap-2">
                <Input
                  id="audio-url"
                  value={audioUrl}
                  onChange={(e) => setAudioUrl(e.target.value)}
                  placeholder="https://example.com/voice.mp3"
                />
                {audioUrl ? (
                  <Button type="button" variant="ghost" onClick={() => setAudioUrl('')}>
                    Bỏ
                  </Button>
                ) : null}
              </div>
            </Field>
            <div className="mt-3 border-t border-slate-200 pt-3">
              <p className="mb-2 text-xs font-medium text-slate-600">
                Hoặc tạo giọng đọc tiếng Việt ngay
              </p>
              <TtsPanel
                text={topic}
                usedUrl={audioUrl}
                onUseAudio={setAudioUrl}
                onClear={() => setAudioUrl('')}
              />
            </div>
          </div>

          <details className="rounded-lg ring-1 ring-slate-200">
            <summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Tùy chọn nâng cao
              <span className="ml-2 text-xs font-normal text-slate-500">
                định dạng, chất lượng, watermark, text overlay
              </span>
            </summary>
            <div className="space-y-3 border-t border-slate-100 px-3 py-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Định dạng đầu ra" htmlFor="output-format">
                  <Select
                    id="output-format"
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                  >
                    <option value="mp4-h264">MP4 H.264</option>
                    <option value="mp4-h265">MP4 H.265</option>
                    <option value="webm">WebM</option>
                  </Select>
                </Field>

                <Field label="Chất lượng" htmlFor="quality">
                  <Select
                    id="quality"
                    value={quality}
                    onChange={(e) => setQuality(e.target.value as Quality)}
                  >
                    <option value="low">Thấp</option>
                    <option value="medium">Trung bình</option>
                    <option value="high">Cao</option>
                  </Select>
                </Field>

                <Field label="FPS" htmlFor="fps" hint="1–60">
                  <Input
                    id="fps"
                    type="number"
                    min={1}
                    max={60}
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                  />
                </Field>

                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="mb-2 text-sm font-medium text-slate-800">Watermark</p>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={watermark.enabled}
                      onChange={(e) =>
                        setWatermark((w) => ({ ...w, enabled: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-brand-600"
                    />
                    Bật watermark
                  </label>
                  {watermark.enabled ? (
                    <div className="mt-2 space-y-2">
                      <Input
                        value={watermark.url}
                        onChange={(e) =>
                          setWatermark((w) => ({ ...w, url: e.target.value }))
                        }
                        placeholder="URL logo PNG"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Select
                          value={watermark.position}
                          onChange={(e) =>
                            setWatermark((w) => ({ ...w, position: e.target.value as typeof w.position }))
                          }
                          aria-label="Vị trí watermark"
                        >
                          <option value="top-left">Top left</option>
                          <option value="top-right">Top right</option>
                          <option value="bottom-left">Bottom left</option>
                          <option value="bottom-right">Bottom right</option>
                        </Select>
                        <Input
                          type="number"
                          min={0.1}
                          max={1}
                          step={0.1}
                          value={watermark.opacity}
                          onChange={(e) =>
                            setWatermark((w) => ({ ...w, opacity: Number(e.target.value) }))
                          }
                          aria-label="Độ mờ watermark"
                        />
                      </div>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={watermark.scale}
                        onChange={(e) =>
                          setWatermark((w) => ({ ...w, scale: Number(e.target.value) }))
                        }
                        placeholder="Scale %"
                      />
                    </div>
                  ) : null}
                </div>

                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="mb-2 text-sm font-medium text-slate-800">Text overlay</p>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={textOverlay.enabled}
                      onChange={(e) =>
                        setTextOverlay((t) => ({ ...t, enabled: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-brand-600"
                    />
                    Bật text overlay
                  </label>
                  {textOverlay.enabled ? (
                    <div className="mt-2 space-y-2">
                      <Textarea
                        rows={2}
                        value={textOverlay.text}
                        onChange={(e) =>
                          setTextOverlay((t) => ({ ...t, text: e.target.value }))
                        }
                        placeholder="Nội dung hiển thị trên video"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          type="number"
                          min={8}
                          max={200}
                          value={textOverlay.fontSize}
                          onChange={(e) =>
                            setTextOverlay((t) => ({ ...t, fontSize: Number(e.target.value) }))
                          }
                          aria-label="Cỡ chữ"
                        />
                        <Input
                          type="color"
                          value={textOverlay.fontColor}
                          onChange={(e) =>
                            setTextOverlay((t) => ({ ...t, fontColor: e.target.value }))
                          }
                          aria-label="Màu chữ"
                          className="h-10 px-1"
                        />
                      </div>
                      <Select
                        value={textOverlay.position}
                        onChange={(e) =>
                          setTextOverlay((t) => ({
                            ...t,
                            position: e.target.value as typeof t.position,
                          }))
                        }
                        aria-label="Vị trí chữ"
                      >
                        <option value="top-center">Top center</option>
                        <option value="bottom-center">Bottom center</option>
                      </Select>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </details>
        </div>
      </Card>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="flex flex-col gap-2 rounded-xl bg-brand-50 p-4 text-sm text-brand-900 ring-1 ring-brand-100 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs">
          Video được render bởi n8n (FFmpeg). Trang này chỉ gửi task và hiển thị kết quả.
        </p>
        <Button type="submit" size="lg" disabled={!canSubmit} className="sm:min-w-[220px]">
          {submitting ? (
            <>
              <Spinner /> Đang gửi task…
            </>
          ) : (
            `Tạo video (${ordered.length})`
          )}
        </Button>
      </div>
    </form>
  );
}
