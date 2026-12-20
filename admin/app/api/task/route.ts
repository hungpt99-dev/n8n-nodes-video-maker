import { NextResponse } from 'next/server';
import { createTask,
  listTasks,
  newTaskId,
  normalizeOptions,
  updateTask,
} from '@/lib/store';
import { applyOrdering } from '@/lib/products';
import { N8nError, createVideoTask } from '@/lib/n8n';
import type { CreateTaskPayload, ProductInput, TaskRecord } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_PRODUCTS = 50;

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function isObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeProducts(input: unknown): { products: ProductInput[]; error?: string } {
  if (!Array.isArray(input)) return { products: [], error: 'Trường "products" phải là mảng.' };
  if (input.length === 0) return { products: [], error: 'Cần ít nhất 1 sản phẩm.' };
  if (input.length > MAX_PRODUCTS) {
    return { products: [], error: `Tối đa ${MAX_PRODUCTS} sản phẩm mỗi lần tạo.` };
  }

  const products: ProductInput[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const raw = input[i];
    if (!isObject(raw)) return { products: [], error: `Sản phẩm #${i + 1} phải là object.` };

    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const imageUrl = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim() : '';
    const productLink =
      typeof raw.productLink === 'string' && raw.productLink.trim()
        ? raw.productLink.trim()
        : undefined;

    if (!name) return { products: [], error: `Sản phẩm #${i + 1} thiếu tên.` };
    if (name.length > 200) {
      return { products: [], error: `Tên sản phẩm #${i + 1} quá dài (tối đa 200).` };
    }
    if (!/^https?:\/\//i.test(imageUrl)) {
      return { products: [], error: `Sản phẩm #${i + 1} có URL ảnh không hợp lệ.` };
    }
    if (productLink && !/^https?:\/\//i.test(productLink)) {
      return { products: [], error: `Sản phẩm #${i + 1} có link affiliate không hợp lệ.` };
    }

    products.push({ name, imageUrl, productLink });
  }

  return { products };
}

function parseAspectRatio(value: unknown): '9:16' | '1:1' | '16:9' {
  const v = String(value ?? '9:16');
  if (v === '9:16' || v === '1:1' || v === '16:9') return v;
  throw new Error('aspectRatio phải là "9:16", "1:1" hoặc "16:9".');
}

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return bad('Body phải là JSON hợp lệ.');
  }

  if (!isObject(body)) return bad('Nội dung request phải là object JSON.');

  const { products, error: productError } = normalizeProducts(body.products);
  if (productError) return bad(productError);

  let aspectRatio: '9:16' | '1:1' | '16:9';
  try {
    aspectRatio = parseAspectRatio(body.aspectRatio);
  } catch (err) {
    return bad(err instanceof Error ? err.message : 'aspectRatio không hợp lệ.');
  }

  const options = normalizeOptions({
    aspectRatio,
    kenBurns: Boolean(body.kenBurns),
    audioUrl: typeof body.audioUrl === 'string' ? body.audioUrl : null,
    defaultImageDuration: body.defaultImageDuration,
    transitionDuration: body.transitionDuration,
    outputFormat: body.outputFormat,
    quality: body.quality,
    fps: body.fps,
    watermark: body.watermark,
    textOverlay: body.textOverlay,
    order: body.order,
  });

  const ordered = applyOrdering(products, options.order);
  const record: TaskRecord = {
    id: newTaskId(),
    status: 'queued',
    products: ordered,
    topic:
      typeof body.topic === 'string' && body.topic.trim()
        ? body.topic.trim().slice(0, 5000)
        : undefined,
    options,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await createTask(record);

  const payload: CreateTaskPayload = {
    products: ordered,
    topic: record.topic,
    aspectRatio: options.aspectRatio,
    kenBurns: options.kenBurns,
    audioUrl: options.audioUrl ?? undefined,
    defaultImageDuration: options.defaultImageDuration,
    transitionDuration: options.transitionDuration,
    outputFormat: options.outputFormat,
    quality: options.quality,
    fps: options.fps,
    watermark: options.watermark,
    textOverlay: options.textOverlay,
    order: options.order,
    requestId: record.id,
  };

  try {
    const { taskId } = await createVideoTask(payload);
    const updated = await updateTask(record.id, { n8nTaskId: taskId, n8nReachable: true });
    return NextResponse.json(
      {
        taskId: record.id,
        status: 'queued',
        n8nTaskId: taskId,
        productCount: ordered.length,
        task: updated ?? record,
      },
      { status: 201 },
    );
  } catch (err) {
    const message =
      err instanceof N8nError
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Không xác định lỗi khi gửi task đến n8n.';

    await updateTask(record.id, {
      status: 'failed',
      error: message,
      n8nReachable: false,
    }).catch(() => undefined);

    return NextResponse.json(
      {
        taskId: record.id,
        status: 'failed',
        error: message,
        n8nTaskId: null,
        task: { ...record, status: 'failed' as const, error: message },
      },
      { status: 502 },
    );
  }
}

export async function GET(req: Request) {
  const limit = Number(new URL(req.url).searchParams.get('limit') || '30');
  const tasks = await listTasks(Number.isFinite(limit) ? limit : 30);
  return NextResponse.json({ tasks });
}
