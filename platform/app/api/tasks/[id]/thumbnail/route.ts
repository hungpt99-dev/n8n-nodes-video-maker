import { NextRequest } from "next/server";
import { authorizeProject, error, json } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { loadTaskRow } from "@/lib/task-service";
import { makeThumbnail } from "@/lib/storage";
import { audit } from "@/lib/audit";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await authorizeProject(request, params.id, [
    "owner",
    "editor",
    "reviewer",
    "viewer",
  ]);
  if ("response" in result) return result.response;

  const admin = getAdminClient();
  const task = await loadTaskRow(admin, params.id);
  if (!task) return error("Không tìm thấy task.", 404);
  if (task.project_id !== params.id) return error("Task không thuộc dự án này.", 403);
  if (!task.video_url) return error("Task chưa có video để tạo ảnh bìa.", 409);

  try {
    const thumbnailUrl = await makeThumbnail(admin, task.video_url, task.id);
    const { data: updated, error: updateError } = await admin
      .from("tasks")
      .update({ thumbnail_url: thumbnailUrl })
      .eq("id", task.id)
      .select()
      .single();
    if (updateError || !updated) {
      return error(`Không lưu được ảnh bìa: ${updateError?.message ?? "unknown"}`, 500);
    }

    await audit(admin, {
      projectId: params.id,
      taskId: task.id,
      actor: result.user?.id ?? null,
      action: "task.thumbnail_generated",
      meta: { thumbnailUrl },
    });

    return json({ thumbnailUrl });
  } catch (caught) {
    return error(
      caught instanceof Error ? caught.message : "Không tạo được ảnh bìa.",
      500
    );
  }
}
