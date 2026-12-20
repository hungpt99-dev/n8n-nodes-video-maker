import { NextRequest } from "next/server";
import { authorizeProject, error, json } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { addAuditForProject } from "@/lib/task-service";
import type { Project } from "@/lib/types";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await authorizeProject(request, params.id, ["owner", "editor"]);
  if ("response" in result) return result.response;

  const source = result.project as unknown as Project;
  const admin = getAdminClient();

  const copy = {
    name: `${source.name} (copy)`,
    description: source.description,
    n8n_workflow_id: source.n8n_workflow_id,
    n8n_workflow_url: source.n8n_workflow_url,
    schedule_cron: source.schedule_cron,
    timezone: source.timezone,
    content_config: source.content_config,
    publish_targets: source.publish_targets,
    approval_policy: source.approval_policy,
    status: "paused" as const,
  };

  const { data: created, error: insertError } = await admin
    .from("projects")
    .insert(copy)
    .select()
    .single();

  if (insertError || !created) {
    return error(`Không nhân bản được dự án: ${insertError?.message ?? "unknown"}`, 500);
  }

  const { error: memberError } = await admin
    .from("project_members")
    .insert({ project_id: created.id, user_id: result.user?.id, role: "owner" });

  if (memberError) {
    await admin.from("projects").delete().eq("id", created.id);
    return error("Không tạo quyền chủ dự án cho bản nhân bản.", 500);
  }

  await addAuditForProject(
    admin,
    created.id,
    "project.duplicated",
    { sourceProjectId: source.id, name: created.name },
    result.user?.id ?? null
  );

  return json({ project: created as Project }, 201);
}
