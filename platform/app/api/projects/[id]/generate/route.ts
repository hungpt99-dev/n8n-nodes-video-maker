import { NextRequest } from "next/server";
import { generateTaskSchema } from "@/lib/validators";
import { authorizeProject, error, json, limit } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  createTaskRow,
  startGeneration,
} from "@/lib/task-service";
import { mergeProjectConfig } from "@/lib/task-config";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const limited = limit(request, "projects:generate");
  if (limited.blocked) return limited.response!;

  const result = await authorizeProject(request, params.id, [
    "owner",
    "editor",
    "reviewer",
  ]);
  if ("response" in result) return result.response;

  const project = result.project as unknown as import("@/lib/types").Project;
  if (project.status !== "active") {
    return error("Dự án đang tạm dừng hoặc lưu trữ.", 409);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = generateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Yêu cầu render không hợp lệ.", 422);
  }

  const overrides: Record<string, unknown> = {
    topic: parsed.data.topic,
    products: parsed.data.products,
    aspectRatio: parsed.data.aspectRatio,
    kenBurns: parsed.data.kenBurns,
    voiceStyle: parsed.data.voiceStyle,
    watermarkUrl: parsed.data.watermark,
    textOverlay: parsed.data.textOverlay,
    topN: parsed.data.topN,
  };
  const config = mergeProjectConfig(project, overrides);
  if (!config.products || config.products.length === 0) {
    return error("Dự án chưa có sản phẩm nào để render.", 422);
  }

  const admin = getAdminClient();
  const task = await createTaskRow(admin, project, config, "queued");
  const start = await startGeneration(admin, task);

  return json(
    {
      taskId: task.id,
      status: start.task?.status ?? task.status,
      error: start.error ?? null,
    },
    start.ok ? 200 : 502
  );
}
