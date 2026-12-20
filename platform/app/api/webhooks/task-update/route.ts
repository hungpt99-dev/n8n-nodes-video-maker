import { NextRequest } from "next/server";
import { webhookTaskUpdateSchema } from "@/lib/validators";
import { error, json, verifyProjectKey } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { getProjectRow, loadTaskRow } from "@/lib/task-service";
import { notifyReview } from "@/lib/notifications";
import { publishTask } from "@/lib/task-service";
import type { Project, Task, TaskStatus } from "@/lib/types";

function resolveStatus(raw: string, policy: Project["approval_policy"]): TaskStatus {
  if (raw === "ready") return "awaiting_review";
  if (raw === "approved" && policy === "manual") return "awaiting_review";
  return raw as TaskStatus;
}

function enabledTargets(project: Project): string[] {
  return (project.publish_targets ?? [])
    .filter((target) => target.enabled !== false)
    .map((target) => target.type);
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = webhookTaskUpdateSchema.safeParse(body);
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

  const status = resolveStatus(parsed.data.status ?? "rendering", project.approval_policy);
  const update: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.videoUrl) update.video_url = parsed.data.videoUrl;
  if (parsed.data.thumbnailUrl) update.thumbnail_url = parsed.data.thumbnailUrl;
  if (parsed.data.error) update.error = parsed.data.error;
  if (status === "rendering") {
    update.started_at = task.started_at ?? new Date().toISOString();
  }
  if (status === "published") update.published_at = new Date().toISOString();

  const { data: updated, error: updateError } = await admin
    .from("tasks")
    .update(update)
    .eq("id", task.id)
    .select()
    .single();

  if (updateError || !updated) {
    return error(`Không cập nhật task: ${updateError?.message ?? "unknown"}`, 500);
  }

  const updatedTask = updated as Task;

  if (status === "awaiting_review" && task.status !== "awaiting_review") {
    await notifyReview(admin, updatedTask, project);
  }

  if (status === "approved" && project.approval_policy === "auto") {
    const published = await publishTask(admin, updatedTask, enabledTargets(project));
    await audit(admin, {
      projectId,
      taskId: task.id,
      action: "task.auto_published",
      meta: { ok: published.ok, error: published.error ?? null },
    });
    return json({ ok: true, task: published.task ?? updatedTask });
  }

  await audit(admin, {
    projectId,
    taskId: task.id,
    action: "task.webhook_update",
    meta: { received: parsed.data.status ?? "rendering", status },
  });

  return json({ ok: true, task: updatedTask });
}
