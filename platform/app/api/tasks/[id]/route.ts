import { NextRequest } from "next/server";
import { authorizeProject, error, json } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { loadTaskRow } from "@/lib/task-service";
import type { Task } from "@/lib/types";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const admin = getAdminClient();
  const task = (await loadTaskRow(admin, params.id)) as Task | null;
  if (!task) return error("Không tìm thấy task.", 404);

  const result = await authorizeProject(request, task.project_id, [
    "owner",
    "editor",
    "reviewer",
    "viewer",
  ]);
  if ("response" in result) return result.response;

  return json({ task });
}
