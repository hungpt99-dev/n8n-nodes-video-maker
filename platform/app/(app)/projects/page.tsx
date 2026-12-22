import { requireUser, getProfile } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import { n8nBaseUrl } from "@/lib/env";
import { computeStats } from "@/lib/stats";
import { nextRun } from "@/lib/schedule";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import type { Project, Task } from "@/lib/types";
import { ProjectsList, type ProjectWithMeta } from "@/components/app/projects-list";
import { CreateProjectDialog } from "@/components/app/create-project-dialog";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const user = await requireUser();
  const admin = getAdminClient();
  const profile = await getProfile(user.id);
  const t = getTranslator(getLocale());
  const isAdmin = profile?.role === "admin";

  let projectIds: string[] | null = null;
  if (!isAdmin) {
    const { data: members } = await admin
      .from("project_members")
      .select("project_id")
      .eq("user_id", user.id);
    projectIds = (members ?? []).map((member) => member.project_id);
  }

  let query = admin.from("projects").select("*");
  if (projectIds) {
    query =
      projectIds.length > 0
        ? query.in("id", projectIds)
        : query.is("id", "00000000-0000-0000-0000-000000000000");
  }

  const { data: projectRows } = await query.order("created_at", {
    ascending: false,
  });
  const projects = (projectRows ?? []) as Project[];

  let taskRows: Array<{ project_id: string; status: Task["status"] }> = [];
  if (projects.length > 0) {
    const { data } = await admin
      .from("tasks")
      .select("project_id,status")
      .in("project_id", projects.map((project) => project.id));
    taskRows = (data ?? []) as Array<{ project_id: string; status: Task["status"] }>;
  }

  const baseUrl = n8nBaseUrl();
  const enriched: ProjectWithMeta[] = projects.map((project) => ({
    ...project,
    stats: computeStats(
      taskRows.filter((task) => task.project_id === project.id),
      project
    ),
    nextRunAt: (() => {
      try {
        return nextRun(project.schedule_cron, project.timezone).toISOString();
      } catch {
        return null;
      }
    })(),
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("projects.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("projects.description")}</p>
        </div>
        <CreateProjectDialog />
      </div>
      <ProjectsList projects={enriched} n8nBaseUrl={baseUrl} />
    </div>
  );
}
