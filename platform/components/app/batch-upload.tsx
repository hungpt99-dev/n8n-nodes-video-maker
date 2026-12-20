"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Papa from "papaparse";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AspectRatio, Product } from "@/lib/types";

interface BatchItem {
  topic?: string;
  products: Product[];
  aspectRatio?: AspectRatio;
  kenBurns?: boolean;
  voiceStyle?: string;
}

const ratios: AspectRatio[] = ["9:16", "1:1", "16:9"];

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function productFrom(value: unknown, label: string): Product {
  if (!value || typeof value !== "object") throw new Error(`${label}: sản phẩm không hợp lệ.`);
  const item = value as Record<string, unknown>;
  const name = String(item.name ?? "").trim();
  const imageUrl = String(item.imageUrl ?? item.image_url ?? "").trim();
  const productLink = item.productLink ? String(item.productLink) : item.product_link ? String(item.product_link) : undefined;
  if (!name) throw new Error(`${label}: thiếu tên sản phẩm.`);
  if (!isHttpUrl(imageUrl)) throw new Error(`${label}: URL ảnh không hợp lệ.`);
  if (productLink && !isHttpUrl(productLink)) throw new Error(`${label}: URL affiliate không hợp lệ.`);
  return {
    name: name.slice(0, 200),
    imageUrl,
    productLink,
    order: item.order ? Number(item.order) : undefined,
  };
}

function normalizeTask(value: unknown, label: string): BatchItem {
  if (!value || typeof value !== "object") throw new Error(`${label}: task không hợp lệ.`);
  const item = value as Record<string, unknown>;
  const rawProducts = item.products ?? (item.name || item.imageUrl ? [item] : undefined);
  if (!Array.isArray(rawProducts) || rawProducts.length === 0) {
    throw new Error(`${label}: thiếu products.`);
  }
  const products = rawProducts.map((product, index) =>
    productFrom(product, `${label} / sản phẩm ${index + 1}`)
  );
  const aspectRatio = item.aspectRatio ?? item.aspect_ratio;
  const ratio = ratios.includes(aspectRatio as AspectRatio) ? (aspectRatio as AspectRatio) : undefined;
  return {
    topic: item.topic ? String(item.topic) : undefined,
    products,
    aspectRatio: ratio,
    kenBurns: typeof item.kenBurns === "boolean" ? item.kenBurns : undefined,
    voiceStyle: item.voiceStyle ? String(item.voiceStyle) : undefined,
  };
}

function parseBatch(text: string): BatchItem[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  let raw: unknown;
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    raw = JSON.parse(trimmed);
    if (Array.isArray(raw)) return raw.map((item, index) => normalizeTask(item, `task ${index + 1}`)).slice(0, 100);
    if (raw && Array.isArray((raw as { items?: unknown }).items)) {
      return (raw as { items: unknown[] }).items
        .map((item, index) => normalizeTask(item, `task ${index + 1}`))
        .slice(0, 100);
    }
    throw new Error("JSON phải là mảng task hoặc có mảng items.");
  }

  const parsed = Papa.parse<Record<string, string>>(trimmed, {
    header: true,
    skipEmptyLines: true,
  });
  if (parsed.errors.length > 0) {
    throw new Error("CSV có lỗi định dạng.");
  }
  const rows = parsed.data;
  if (rows.length === 0) throw new Error("CSV rỗng.");

  const hasGroup = rows.some((row) => row.batch || row.group || row.task);
  if (!hasGroup) {
    return rows
      .map((row, index) =>
        normalizeTask(
          {
            topic: row.topic,
            products: [row],
            aspectRatio: row.aspect_ratio ?? row.aspectRatio,
            kenBurns: row.ken_burns ?? row.kenBurns === "true",
            voiceStyle: row.voice_style ?? row.voiceStyle,
          },
          `dòng ${index + 2}`
        )
      )
      .slice(0, 100);
  }

  const groups = new Map<string, Record<string, string>[]>();
  rows.forEach((row, index) => {
    const key = row.batch ?? row.group ?? row.task ?? `row-${index}`;
    const current = groups.get(key) ?? [];
    current.push(row);
    groups.set(key, current);
  });

  return [...groups.entries()]
    .map(([key, groupRows]) =>
      normalizeTask(
        {
          topic: groupRows[0]?.topic,
          products: groupRows,
          aspectRatio: groupRows[0]?.aspect_ratio ?? groupRows[0]?.aspectRatio,
          kenBurns:
            groupRows[0]?.ken_burns === "true" || groupRows[0]?.kenBurns === "true",
          voiceStyle: groupRows[0]?.voice_style ?? groupRows[0]?.voiceStyle,
        },
        `nhóm ${key}`
      )
    )
    .slice(0, 100);
}

export function BatchUpload({
  projectId,
  onSuccess,
}: {
  projectId: string;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [items, setItems] = useState<BatchItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update(value: string) {
    setText(value);
    try {
      setItems(parseBatch(value));
      setError(null);
    } catch (err) {
      setItems([]);
      setError(err instanceof Error ? err.message : "Dữ liệu không hợp lệ.");
    }
  }

  const preview = useMemo(() => items.length, [items]);

  async function submit() {
    if (items.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/tasks/batch`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId, items }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không tạo được batch task.");
      toast.success(`Đã tạo ${data.count ?? items.length} task.`);
      setText("");
      setItems([]);
      onSuccess?.();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không tạo được batch task.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <Label htmlFor="batch-input">JSON hoặc CSV</Label>
        <Textarea
          id="batch-input"
          rows={8}
          value={text}
          onChange={(event) => update(event.target.value)}
          placeholder={'{"topic":"...","products":[{"name":"...","imageUrl":"..."}]}\n\nCSV: batch,name,imageUrl,productLink,aspect_ratio,ken_burns'}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="text-sm"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            update(await file.text());
          }}
        />
        <Button type="button" variant="outline" onClick={() => update("")}>
          Xoá
        </Button>
        <Button type="button" onClick={submit} disabled={items.length === 0 || submitting}>
          {submitting ? "Đang tạo..." : `Tạo ${preview || 0} task`}
        </Button>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {items.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Sẽ tạo {items.length} task. Mỗi task có sản phẩm và cài đặt riêng (nếu có).
        </p>
      ) : null}
    </div>
  );
}
