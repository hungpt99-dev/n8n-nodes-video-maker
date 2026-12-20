import { NextRequest } from "next/server";
import { authorizeProject, error, json } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { loadTaskRow, publishTask, startGeneration } from "@/lib/task-service";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await authorizeProject(request, params.id, [
    "owner",
    "editor",
    "reviewer",
  ]);
  if ("response" in result) return result.response;

  const admin = getAdminClient();
  const task = await loadTaskRow(admin, params.id);
  if (!task) return error("Không tìm thấy task.", 404);
  if (task.project_id !== params.id) return error("Task không thuộc dự án này.", 403);

  if (task.status === "approved") {
    const targets = (result.project as { publish_targets?: unknown }).publish_targets;
    const enabled =
      Array.isArray(targets)
        ? (targets as Array<{ type: string; enabled?: boolean }>)
            .filter((target) => target.enabled !== false)
            .map((target) => target.type)
        : [];
    const published = await publishTask(admin, task, enabled);
    return json(
      { ok: published.ok, task: published.task ?? task, error: published.error ?? null },
      published.ok ? 200 : 502
    );
  }

  if (!["failed", "queued", "rendering"].includes(task.status)) {
    return error("Task này không thể tạo lại ở trạng thái hiện tại.", 409);
  }

  const started = await startGeneration(admin, task);
  return json(
    { ok: started.ok, task: started.task ?? task, error: started.error ?? null },
    started.ok ? 200 : 502
  );
}
