import { NextRequest } from "next/server";
import { webhookReadySchema } from "@/lib/validators";
import { error, json, verifyProjectKey } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { getProjectRow, loadTaskRow } from "@/lib/task-service";
import { notifyReview } from "@/lib/notifications";
import type { Task } from "@/lib/types";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = webhookReadySchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Callback không hợp lệ.", 422);
  }

  const admin = getAdminClient();
  const task = await loadTaskRow(admin, parsed.data.taskId);
  if (!task) return error("Không tìm thấy task.", 404);

  const projectId = parsed.data.projectId ?? task.project_id;
  if (!(await verifyProjectKey(request, projectId))) {
    return error("API key không hợp lệ hoặc đã thu hồi.", 403);
  }

  const project = await getProjectRow(admin, projectId);
  if (!project) return error("Không tìm thấy dự án.", 404);

  if (!["queued", "rendering", "awaiting_review"].includes(task.status)) {
    return error("Task không thể chuyển vào review ở trạng thái hiện tại.", 409);
  }

  const { data: updated, error: updateError } = await admin
    .from("tasks")
    .update({ status: "awaiting_review", updated_at: new Date().toISOString() })
    .eq("id", task.id)
    .select()
    .single();

  if (updateError || !updated) {
    return error(`Không cập nhật task: ${updateError?.message ?? "unknown"}`, 500);
  }

  if (task.status !== "awaiting_review") {
    await notifyReview(admin, updated as Task, project);
  }

  await audit(admin, {
    projectId,
    taskId: task.id,
    action: "task.ready_for_review",
    meta: { previousStatus: task.status },
  });

  return json({ ok: true, task: updated });
}
