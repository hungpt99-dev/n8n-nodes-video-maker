import { NextRequest } from "next/server";
import { error, json, verifyProjectKey } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!(await verifyProjectKey(request, params.id))) {
    return error("API key không hợp lệ hoặc đã thu hồi.", 403);
  }

  const { data: project, error: fetchError } = await getAdminClient()
    .from("projects")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();

  if (fetchError || !project) return error("Không tìm thấy dự án.", 404);

  return json({
    projectId: project.id,
    name: project.name,
    schedule_cron: project.schedule_cron,
    timezone: project.timezone,
    content_config: project.content_config,
    publish_targets: project.publish_targets,
    approval_policy: project.approval_policy,
    n8n_workflow_id: project.n8n_workflow_id,
    n8n_workflow_url: project.n8n_workflow_url,
    status: project.status,
  });
}
