import { NextRequest } from "next/server";
import { batchTaskSchema } from "@/lib/validators";
import { authorizeProject, error, json, limit } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { addAuditForProject, createTaskRow, startGeneration } from "@/lib/task-service";
import { mergeProjectConfig } from "@/lib/task-config";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const limited = limit(request, "projects:batch");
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

  const parsed = batchTaskSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Batch không hợp lệ.", 422);
  }

  const admin = getAdminClient();
  const settled = await Promise.allSettled(
    parsed.data.items.map(async (item) => {
      const config = mergeProjectConfig(project, item);
      if (!config.products || config.products.length === 0) {
        throw new Error("Task không có sản phẩm.");
      }
      const task = await createTaskRow(admin, project, config, "queued");
      const start = await startGeneration(admin, task);
      return { taskId: task.id, ok: start.ok, error: start.error ?? null };
    })
  );

  const taskIds: string[] = [];
  const failures: Array<{ taskId: string | null; error: string }> = [];

  for (const entry of settled) {
    if (entry.status === "fulfilled") {
      taskIds.push(entry.value.taskId);
      if (!entry.value.ok) {
        failures.push({ taskId: entry.value.taskId, error: entry.value.error ?? "Render thất bại." });
      }
    } else {
      failures.push({ taskId: null, error: entry.reason instanceof Error ? entry.reason.message : "Batch thất bại." });
    }
  }

  if (taskIds.length === 0) {
    return error("Không tạo được task nào. " + failures[0]?.error, 502);
  }

  await addAuditForProject(
    admin,
    project.id,
    "task.batch_created",
    { requested: parsed.data.items.length, created: taskIds.length, failures: failures.length },
    result.user?.id ?? null
  );

  return json({ count: taskIds.length, taskIds, failures }, 201);
}
