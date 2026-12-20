import { NextRequest } from "next/server";
import { projectSchema } from "@/lib/validators";
import { getUser } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import { json, error, limit, authorizeProject } from "@/lib/api";
import { addAuditForProject } from "@/lib/task-service";
import type { Project } from "@/lib/types";

export async function GET() {
  const user = await getUser();
  if (!user) return error("Chưa đăng nhập.", 401);

  const admin = getAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  let query = admin.from("projects").select("*");
  if (profile?.role !== "admin") {
    const { data: members } = await admin
      .from("project_members")
      .select("project_id")
      .eq("user_id", user.id);
    const ids = (members ?? []).map((member) => member.project_id);
    query = ids.length > 0 ? query.in("id", ids) : query.is("id", "00000000-0000-0000-0000-000000000000");
  }

  const { data, error: fetchError } = await query.order("created_at", {
    ascending: false,
  });
  if (fetchError) return error("Không tải được dự án.", 500);

  return json((data ?? []) as Project[]);
}

export async function POST(request: NextRequest) {
  const limited = limit(request, "projects:create");
  if (limited.blocked) return limited.response!;

  const user = await getUser();
  if (!user) return error("Chưa đăng nhập.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = projectSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Dữ liệu dự án không hợp lệ.", 422);
  }

  const admin = getAdminClient();
  const { data: project, error: insertError } = await admin
    .from("projects")
    .insert({ ...parsed.data, owner_id: user.id })
    .select()
    .single();

  if (insertError || !project) {
    return error(`Không tạo được dự án: ${insertError?.message ?? "unknown"}`, 500);
  }

  const { error: memberError } = await admin
    .from("project_members")
    .insert({ project_id: project.id, user_id: user.id, role: "owner" });

  if (memberError) {
    await admin.from("projects").delete().eq("id", project.id);
    return error("Không thêm chủ dự án: " + memberError.message, 500);
  }

  await addAuditForProject(admin, project.id, "project.created", { name: project.name }, user.id);

  return json(project as Project, 201);
}
