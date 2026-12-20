import { NextRequest } from "next/server";
import { approvalSchema } from "@/lib/validators";
import { authorizeProject, error, json } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { applyDecision, loadTaskRow } from "@/lib/task-service";
import type { ContentConfig, Project } from "@/lib/types";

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = approvalSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Quyết định duyệt không hợp lệ.", 422);
  }

  const admin = getAdminClient();
  const task = await loadTaskRow(admin, params.id);
  if (!task) return error("Không tìm thấy task.", 404);
  if (task.project_id !== params.id) return error("Task không thuộc dự án này.", 403);

  const project = (
    (await admin.from("projects").select("*").eq("id", params.id).maybeSingle()).data
  ) as Project | null;
  if (!project) return error("Không tìm thấy dự án.", 404);

  const base = (task.payload?.config as ContentConfig | undefined) ?? project.content_config;
  const edited = parsed.data.editedConfig
    ? {
        ...base,
        ...parsed.data.editedConfig,
        products: parsed.data.editedConfig.products ?? base.products,
      }
    : undefined;

  const applied = await applyDecision(
    admin,
    task,
    {
      decision: parsed.data.decision,
      notes: parsed.data.notes,
      editedConfig: edited,
    },
    result.user?.id ?? null
  );

  return json({
    ok: true,
    task: applied.task,
    start: applied.start ?? null,
    publish: applied.publish ?? null,
    approval: applied.approval,
  });
}
