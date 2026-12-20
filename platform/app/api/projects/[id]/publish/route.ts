import { NextRequest } from "next/server";
import { publishSchema } from "@/lib/validators";
import { authorizeProject, error, json } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { loadTaskRow, publishTask } from "@/lib/task-service";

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

  const parsed = publishSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Yêu cầu đăng tải không hợp lệ.", 422);
  }

  const admin = getAdminClient();
  const task = await loadTaskRow(admin, parsed.data.taskId);
  if (!task) return error("Không tìm thấy task.", 404);
  if (task.project_id !== params.id) return error("Task không thuộc dự án này.", 403);

  const published = await publishTask(admin, task, parsed.data.targets);
  return json(
    { ok: published.ok, task: published.task ?? task, error: published.error ?? null },
    published.ok ? 200 : 502
  );
}
