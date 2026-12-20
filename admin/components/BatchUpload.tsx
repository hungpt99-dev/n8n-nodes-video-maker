'use client';

import { useMemo, useRef, useState } from 'react';
import type { TaskRecord } from '@/lib/types';
import { parseProductsFile } from '@/lib/parse-file';
import { Alert, Button, Spinner } from './ui';

type Options = {
  aspectRatio: '9:16' | '1:1' | '16:9';
  kenBurns: boolean;
  duration: number;
};

const CONCURRENCY = 2;

export default function BatchUpload({
  onCreated,
  notify,
}: {
  onCreated: (task: TaskRecord) => void;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<{
    products: TaskRecord['products'];
    errors: string[];
  } | null>(null);
  const [options, setOptions] = useState<Options>({
    aspectRatio: '9:16',
    kenBurns: false,
    duration: 3,
  });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<{
    created: number;
    failed: number;
    errors: string[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setResult(null);
    setFileName(null);
    setParsed(null);
    if (!file) return;

    setFileName(file.name);
    try {
      const text = await file.text();
      const out = parseProductsFile(text, file.name);
      setParsed({ products: out.products, errors: out.errors });
    } catch {
      setParsed({ products: [], errors: ['Không đọc được file.'] });
    }
  }

  const tooMany = parsed ? parsed.products.length > 20 : false;

  async function submit() {
    if (!parsed || parsed.products.length === 0) return;
    if (tooMany) {
      notify('Tối đa 20 sản phẩm/t lần batch.', 'error');
      return;
    }

    setBusy(true);
    setProgress(null);
    setResult(null);
    const created: TaskRecord[] = [];
    const errors: string[] = [];
    const items = parsed?.products ?? [];

    let index = 0;
    async function worker() {
      while (index < items.length) {
        const i = index;
        index += 1;
        setProgress(`Đang tạo ${i + 1}/${items.length}…`);
        try {
          const res = await fetch('/api/task', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              products: [items[i]],
              aspectRatio: options.aspectRatio,
              kenBurns: options.kenBurns,
              defaultImageDuration: options.duration,
              order: { topN: null, sortBy: 'input' },
            }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
          created.push(data.task as TaskRecord);
          onCreated(data.task as TaskRecord);
        } catch (err) {
          errors.push(`${items[i].name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker),
    );

    setBusy(false);
    setProgress(null);
    setResult({ created: created.length, failed: errors.length, errors });
    notify(
      errors.length === 0
        ? `Đã tạo ${created.length} task.`
        : `Đã tạo ${created.length} task, ${errors.length} lỗi.`,
      errors.length === 0 ? 'success' : 'error',
    );
  }

  const preview = useMemo(() => parsed?.products.slice(0, 8) ?? [], [parsed]);

  return (
    <details className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <summary className="cursor-pointer list-none text-base font-semibold text-slate-900">
        Tạo nhiều video từ CSV / JSON
        <span className="ml-2 text-xs font-normal text-slate-500">batch</span>
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-500">
          CSV (phẩy) hoặc pipe-delimited, hoặc JSON là mảng object với các trường
          name, imageUrl, productLink. Tối đa 20 sản phẩm mỗi lần; 2 task chạy song song.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()} disabled={busy}>
            Chọn file
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={onFile}
          />
          {fileName ? <span className="text-xs text-slate-500">{fileName}</span> : null}
        </div>

        {parsed ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-medium text-slate-800">{parsed.products.length} sản phẩm</span>
              {parsed.errors.length > 0 ? (
                <span className="text-amber-700">{parsed.errors.length} dòng bị bỏ</span>
              ) : null}
            </div>

            {parsed.errors.length > 0 ? (
              <Alert tone="info">
                <ul className="list-disc pl-4">
                  {parsed.errors.slice(0, 5).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </Alert>
            ) : null}

            {tooMany ? (
              <Alert tone="error">File có quá nhiều sản phẩm (tối đa 20). Hãy chia nhỏ file.</Alert>
            ) : null}

            <div className="overflow-hidden rounded-lg ring-1 ring-slate-200">
              <table className="min-w-full text-xs">
                <thead className="bg-slate-50 text-left text-slate-500">
                  <tr>
                    <th className="px-2 py-1.5">#</th>
                    <th className="px-2 py-1.5">Tên</th>
                    <th className="px-2 py-1.5">Ảnh</th>
                    <th className="px-2 py-1.5">Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.map((p, i) => (
                    <tr key={`${p.name}-${i}`}>
                      <td className="px-2 py-1.5">{i + 1}</td>
                      <td className="max-w-[220px] truncate px-2 py-1.5 font-medium text-slate-800">
                        {p.name}
                      </td>
                      <td className="px-2 py-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.imageUrl}
                          alt=""
                          className="h-8 w-11 rounded object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      </td>
                      <td className="max-w-[220px] truncate px-2 py-1.5 text-slate-500">
                        {p.productLink ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsed.products.length > preview.length ? (
                <p className="border-t border-slate-100 bg-slate-50 px-2 py-1 text-[11px] text-slate-500">
                  … và {parsed.products.length - preview.length} sản phẩm khác
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-medium text-slate-700">
            Tỉ lệ
            <select
              className="mt-1 h-9 w-full rounded-lg border-0 bg-white px-2 text-sm shadow-sm ring-1 ring-inset ring-slate-300"
              value={options.aspectRatio}
              onChange={(e) =>
                setOptions((o) => ({
                  ...o,
                  aspectRatio: e.target.value as Options['aspectRatio'],
                }))
              }
            >
              <option value="9:16">9:16</option>
              <option value="1:1">1:1</option>
              <option value="16:9">16:9</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={options.kenBurns}
              onChange={(e) => setOptions((o) => ({ ...o, kenBurns: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            Ken Burns (mặc định tắt)
          </label>

          <label className="text-xs font-medium text-slate-700">
            Mỗi ảnh (giây)
            <input
              type="number"
              min={0.5}
              max={120}
              step={0.1}
              value={options.duration}
              onChange={(e) =>
                setOptions((o) => ({ ...o, duration: Number(e.target.value) }))
              }
              className="mt-1 h-9 w-full rounded-lg border-0 bg-white px-2 text-sm shadow-sm ring-1 ring-inset ring-slate-300"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={submit}
            disabled={!parsed || parsed.products.length === 0 || tooMany || busy}
          >
            {busy ? (
              <>
                <Spinner /> {progress ?? 'Đang tạo…'}
              </>
            ) : (
              `Tạo ${parsed?.products.length ?? 0} video`
            )}
          </Button>
          {parsed && parsed.products.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setParsed(null);
                setFileName(null);
                setResult(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            >
              Xoá
            </Button>
          ) : null}
        </div>

        {result ? (
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 ring-1 ring-slate-200">
            <p className="font-medium text-slate-800">
              Kết quả: {result.created} thành công · {result.failed} lỗi
            </p>
            <p className="mt-1 text-slate-500">
              Các task đã xuất hiện ở danh sách bên phải (tự động kiểm tra 3 giây).
            </p>
            {result.errors.length > 0 ? (
              <ul className="mt-2 list-disc pl-4 text-rose-700">
                {result.errors.slice(0, 10).map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}
