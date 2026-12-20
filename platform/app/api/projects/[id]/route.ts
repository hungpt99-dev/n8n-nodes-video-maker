import { NextRequest } from "next/server";
import { projectUpdateSchema } from "@/lib/validators";
import { authorizeProject, error, json } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { addAuditForProject } from "@/lib/task-service";
import type { Project } from "@/lib/types";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await authorizeProject(_request, params.id);
  if ("response" in result) return result.response;

  return json({ project: result.project, role: result.member?.role });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await authorizeProject(request, params.id, ["owner", "editor"]);
  if ("response" in result) return result.response;

  const { project } = result;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = projectUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Dữ liệu dự án không hợp lệ.", 422);
  }

  const admin = getAdminClient();
  const current = project as unknown as Project;
  const data: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const changed: string[] = [];

  if (parsed.data.name !== undefined) {
    data.name = parsed.data.name;
    changed.push("name");
  }
  if (parsed.data.description !== undefined) {
    data.description = parsed.data.description;
    changed.push("description");
  }
  if (parsed.data.n8n_workflow_id !== undefined) {
    data.n8n_workflow_id = parsed.data.n8n_workflow_id;
    changed.push("n8n_workflow_id");
  }
  if (parsed.data.n8n_workflow_url !== undefined) {
    data.n8n_workflow_url = parsed.data.n8n_workflow_url;
    changed.push("n8n_workflow_url");
  }
  if (parsed.data.schedule_cron !== undefined) {
    data.schedule_cron = parsed.data.schedule_cron;
    changed.push("schedule_cron");
  }
  if (parsed.data.timezone !== undefined) {
    data.timezone = parsed.data.timezone;
    changed.push("timezone");
  }
  if (parsed.data.status !== undefined) {
    data.status = parsed.data.status;
    changed.push("status");
  }
  if (parsed.data.approval_policy !== undefined) {
    data.approval_policy = parsed.data.approval_policy;
    changed.push("approval_policy");
  }
  if (parsed.data.publish_targets !== undefined) {
    data.publish_targets = parsed.data.publish_targets;
    changed.push("publish_targets");
  }
  if (parsed.data.content_config !== undefined) {
    data.content_config = {
      ...(current.content_config ?? {}),
      ...parsed.data.content_config,
    };
    changed.push("content_config");
  }

  if (changed.length === 0) return json({ project: current });

  const { data: updated, error: updateError } = await admin
    .from("projects")
    .update(data)
    .eq("id", current.id)
    .select()
    .single();

  if (updateError || !updated) {
    return error(`Không cập nhật dự án: ${updateError?.message ?? "unknown"}`, 500);
  }

  await addAuditForProject(admin, current.id, "project.updated", { changed }, result.user?.id ?? null);

  return json({ project: updated as Project, role: result.member?.role });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await authorizeProject(request, params.id, ["owner"]);
  if ("response" in result) return result.response;

  const profile = await getAdminClient()
    .from("profiles")
    .select("role")
    .eq("id", result.user?.id ?? "")
    .maybeSingle();

  if (profile?.data?.role !== "admin" && result.member?.role !== "owner") {
    return error("Chỉ chủ dự án hoặc admin có thể xoá dự án này.", 403);
  }

  const admin = getAdminClient();
  await admin
    .from("audit_logs")
    .update({ project_id: null, task_id: null })
    .eq("project_id", params.id);

  const { error: deleteError } = await admin
    .from("projects")
    .delete()
    .eq("id", params.id);

  if (deleteError) return error(`Không xoá được dự án: ${deleteError.message}`, 500);

  return json({ ok: true });
}
