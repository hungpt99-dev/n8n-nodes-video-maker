import type { AdminClient } from "./supabase/admin";
import { audit } from "./audit";
import { callN8n, N8N_WEBHOOK_PATHS } from "./n8n";
import { logger } from "./logger";
import {
  buildPayload,
  buildTextOverlay,
  selectTopN,
} from "./products";
import { notifyPublish } from "./notifications";
import type {
  ApprovalDecision,
  ContentConfig,
  Project,
  PublishTarget,
  Task,
  TaskStatus,
} from "./types";

export interface DecisionInput {
  decision: ApprovalDecision;
  notes?: string;
  editedConfig?: ContentConfig;
}

export async function getProjectRow(
  admin: AdminClient,
  projectId: string
): Promise<Project | null> {
  const { data, error } = await admin
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();

  if (error) {
    logger.error("project load failed", { projectId, message: error.message });
    return null;
  }
  return (data as Project | null) ?? null;
}

export async function loadTaskRow(
  admin: AdminClient,
  taskId: string
): Promise<Task | null> {
  const { data, error } = await admin
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .maybeSingle();

  if (error) {
    logger.error("task load failed", { taskId, message: error.message });
    return null;
  }
  return (data as Task | null) ?? null;
}

export async function createTaskRow(
  admin: AdminClient,
  project: Project,
  config: ContentConfig,
  status: TaskStatus = "queued"
): Promise<Task> {
  const { data, error } = await admin
    .from("tasks")
    .insert({
      project_id: project.id,
      status,
      payload: { config },
      publish_targets: project.publish_targets ?? [],
      attempts: 0,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Không tạo task: ${error?.message ?? "unknown error"}`);
  }
  return data as Task;
}

export async function startGeneration(
  admin: AdminClient,
  task: Task,
  overrides: Partial<ContentConfig> = {}
): Promise<{ ok: boolean; task?: Task; error?: string }> {
  const project = await getProjectRow(admin, task.project_id);
  if (!project) throw new Error("Project not found");

  const base = (task.payload?.config as ContentConfig | undefined) ?? project.content_config;
  const config = buildPayload(base, overrides);
  if (!config.products || config.products.length === 0) {
    throw new Error("Danh sách sản phẩm rỗng.");
  }

  const selected = selectTopN(config.products, config.topN);
  const payloadConfig: ContentConfig = { ...config, products: selected };

  const { data: updated, error: updateError } = await admin
    .from("tasks")
    .update({
      status: "rendering",
      started_at: new Date().toISOString(),
      error: null,
      attempts: (task.attempts ?? 0) + 1,
      payload: { ...task.payload, config: payloadConfig },
    })
    .eq("id", task.id)
    .select()
    .single();

  if (updateError || !updated) {
    throw new Error(`Không cập nhật task: ${updateError?.message ?? "unknown"}`);
  }

  const updatedTask = updated as Task;
  const body = {
    taskId: task.id,
    projectId: project.id,
    products: selected,
    topic: config.topic ?? "",
    aspectRatio: config.aspectRatio,
    kenBurns: config.kenBurns,
    voiceStyle: config.voiceStyle ?? "",
    watermark: config.watermarkUrl ?? "",
    audioUrl: config.audioUrl ?? "",
    textOverlay: buildTextOverlay(payloadConfig),
    defaultImageDuration: config.defaultImageDuration ?? 3,
    transition: config.transition ?? "fade",
    transitionDuration: config.transitionDuration ?? 0.5,
  };

  try {
    const result = (await callN8n<{ taskId?: string }>(
      N8N_WEBHOOK_PATHS.create,
      body
    )) as { taskId?: string };
    const n8nTaskId = result?.taskId ?? null;

    const { data: withN8n } = await admin
      .from("tasks")
      .update({ n8n_task_id: n8nTaskId })
      .eq("id", task.id)
      .select()
      .single();

    await audit(admin, {
      projectId: project.id,
      taskId: task.id,
      action: "task.render_requested",
      meta: { n8nTaskId, productCount: selected.length, aspectRatio: config.aspectRatio },
    });

    return { ok: true, task: (withN8n ?? updatedTask) as Task };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Không gọi được n8n để bắt đầu render.";
    const { data: failed } = await admin
      .from("tasks")
      .update({ status: "failed", error: message })
      .eq("id", task.id)
      .select()
      .single();

    await audit(admin, {
      projectId: project.id,
      taskId: task.id,
      action: "task.render_failed",
      meta: { reason: message },
    });
    logger.error("n8n render request failed", { taskId: task.id, message });

    return {
      ok: false,
      error: message,
      task: (failed ?? updatedTask) as Task,
    };
  }
}

export async function publishTask(
  admin: AdminClient,
  task: Task,
  targets?: string[]
): Promise<{ ok: boolean; task?: Task; error?: string }> {
  const project = await getProjectRow(admin, task.project_id);
  if (!project) throw new Error("Project not found");

  const enabledTargets =
    targets && targets.length > 0
      ? targets
      : (project.publish_targets ?? [])
          .filter((target) => target.enabled !== false)
          .map((target) => target.type);

  if (enabledTargets.length === 0) {
    const { data: published } = await admin
      .from("tasks")
      .update({
        status: "published",
        published_at: new Date().toISOString(),
        publish_results: { skipped: true, reason: "no_publish_targets" },
        error: null,
      })
      .eq("id", task.id)
      .select()
      .single();

    await audit(admin, {
      projectId: project.id,
      taskId: task.id,
      action: "task.publish_skipped",
      meta: { reason: "no_publish_targets" },
    });
    await notifyPublish(admin, (published ?? task) as Task, project, true);
    return { ok: true, task: (published ?? task) as Task };
  }

  try {
    const result = await callN8n<unknown>(N8N_WEBHOOK_PATHS.publish, {
      taskId: task.id,
      projectId: task.project_id,
      targets: enabledTargets,
      videoUrl: task.video_url,
      thumbnailUrl: task.thumbnail_url,
    });

    if (
      result &&
      typeof result === "object" &&
      "ok" in result &&
      (result as { ok?: boolean }).ok === false
    ) {
      throw new Error(
        (result as { error?: string }).error ?? "n8n báo cáo đăng tải thất bại."
      );
    }

    const { data: published } = await admin
      .from("tasks")
      .update({
        status: "published",
        published_at: new Date().toISOString(),
        publish_results: result,
        error: null,
      })
      .eq("id", task.id)
      .select()
      .single();

    await audit(admin, {
      projectId: project.id,
      taskId: task.id,
      action: "task.published",
      meta: { targets: enabledTargets, result },
    });
    await notifyPublish(admin, (published ?? task) as Task, project, true);

    return { ok: true, task: (published ?? task) as Task };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Không đăng video lên n8n.";
    const nextStatus: TaskStatus = task.status === "approved" ? "approved" : "failed";

    const { data: failed } = await admin
      .from("tasks")
      .update({ status: nextStatus, error: message })
      .eq("id", task.id)
      .select()
      .single();

    await audit(admin, {
      projectId: project.id,
      taskId: task.id,
      action: "task.publish_failed",
      meta: { targets: enabledTargets, reason: message },
    });
    await notifyPublish(admin, (failed ?? task) as Task, project, false);

    return {
      ok: false,
      error: message,
      task: (failed ?? task) as Task,
    };
  }
}

export async function applyDecision(
  admin: AdminClient,
  task: Task,
  input: DecisionInput,
  reviewerId: string | null
): Promise<{
  approval: unknown;
  task: Task;
  start?: { ok: boolean; task?: Task; error?: string };
  publish?: { ok: boolean; task?: Task; error?: string };
}> {
  const project = await getProjectRow(admin, task.project_id);
  if (!project) throw new Error("Project not found");

  const { data: approval, error: approvalError } = await admin
    .from("approvals")
    .insert({
      task_id: task.id,
      reviewer_id: reviewerId,
      decision: input.decision,
      notes: input.notes ?? null,
      edited_config: input.editedConfig ?? null,
    })
    .select()
    .single();

  if (approvalError || !approval) {
    throw new Error(`Không lưu quyết định duyệt: ${approvalError?.message ?? "unknown"}`);
  }

  if (input.decision === "reject") {
    const { data: rejected } = await admin
      .from("tasks")
      .update({ status: "rejected", error: input.notes ?? null })
      .eq("id", task.id)
      .select()
      .single();

    await audit(admin, {
      projectId: project.id,
      taskId: task.id,
      actor: reviewerId,
      action: "task.rejected",
      meta: { notes: input.notes ?? null },
    });

    return { approval, task: (rejected ?? task) as Task };
  }

  if (input.decision === "edit") {
    if (!input.editedConfig) {
      throw new Error("Việc chỉnh sửa cần editedConfig.");
    }

    const { data: queued, error: updateError } = await admin
      .from("tasks")
      .update({
        payload: { ...task.payload, config: input.editedConfig },
        status: "queued",
        error: null,
        started_at: null,
      })
      .eq("id", task.id)
      .select()
      .single();

    if (updateError || !queued) {
      throw new Error(`Không cập nhật task để render lại: ${updateError?.message ?? "unknown"}`);
    }

    await audit(admin, {
      projectId: project.id,
      taskId: task.id,
      actor: reviewerId,
      action: "task.edit_requeued",
      meta: { notes: input.notes ?? null },
    });

    const start = await startGeneration(admin, queued as Task);
    return { approval, task: start.task ?? (queued as Task), start };
  }

  const { data: approved } = await admin
    .from("tasks")
    .update({ status: "approved", updated_at: new Date().toISOString() })
    .eq("id", task.id)
    .select()
    .single();

  await audit(admin, {
    projectId: project.id,
    taskId: task.id,
    actor: reviewerId,
    action: "task.approved",
    meta: { notes: input.notes ?? null },
  });

  const approvedTask = (approved ?? task) as Task;
  const enabledTargets = (project.publish_targets ?? [])
    .filter((target) => target.enabled !== false)
    .map((target) => target.type);

  if (enabledTargets.length === 0) {
    const { data: published } = await admin
      .from("tasks")
      .update({
        status: "published",
        published_at: new Date().toISOString(),
        publish_results: { skipped: true, reason: "no_publish_targets" },
        error: null,
      })
      .eq("id", task.id)
      .select()
      .single();

    await audit(admin, {
      projectId: project.id,
      taskId: task.id,
      action: "task.published",
      meta: { skipped: true, reason: "no_publish_targets" },
    });
    await notifyPublish(admin, (published ?? approvedTask) as Task, project, true);

    return { approval, task: (published ?? approvedTask) as Task };
  }

  const publish = await publishTask(admin, approvedTask, enabledTargets);
  return { approval, task: publish.task ?? approvedTask, publish };
}

export async function addAuditForProject(
  admin: AdminClient,
  projectId: string,
  action: string,
  meta?: Record<string, unknown>,
  actor?: string | null
): Promise<void> {
  await audit(admin, { projectId, action, meta, actor });
}

export type { PublishTarget };
