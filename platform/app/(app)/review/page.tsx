import { requireUser, getProfile } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import type { TaskWithProject } from "@/lib/types";
import { ReviewQueue } from "@/components/app/review-queue";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const user = await requireUser();
  const admin = getAdminClient();
  const profile = await getProfile(user.id);

  let query = admin
    .from("tasks")
    .select("*, projects(*)")
    .eq("status", "awaiting_review");

  if (profile?.role !== "admin") {
    const { data: members } = await admin
      .from("project_members")
      .select("project_id")
      .eq("user_id", user.id);
    const projectIds = (members ?? []).map((member) => member.project_id);
    query =
      projectIds.length > 0
        ? query.in("project_id", projectIds)
        : query.is("project_id", "00000000-0000-0000-0000-000000000000");
  }

  const { data } = await query.order("created_at", { ascending: true });

  const tasks = ((data ?? []) as Record<string, unknown>[]).map((row) => {
    const nested = row.projects;
    const projects = Array.isArray(nested)
      ? ((nested[0] as TaskWithProject["projects"]) ?? null)
      : (nested as TaskWithProject["projects"]);
    return { ...row, projects } as TaskWithProject;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Hàng đợi duyệt</h1>
        <p className="text-sm text-muted-foreground">
          Xem video, duyệt/từ chối, hoặc sửa nội dung và render lại. Phím A/R/E để nhanh.
        </p>
      </div>
      <ReviewQueue tasks={tasks} />
    </div>
  );
}
