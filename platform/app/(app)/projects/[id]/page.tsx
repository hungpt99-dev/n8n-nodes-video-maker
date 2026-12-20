import { requireProjectMember } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import { n8nBaseUrl } from "@/lib/env";
import { getProjectStats } from "@/lib/stats";
import type { AuditLog, Task } from "@/lib/types";
import { ProjectWorkspace } from "@/components/app/project-workspace";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
}: {
  params: { id: string };
}) {
  const { project } = await requireProjectMember(params.id);
  const admin = getAdminClient();

  const { data: taskRows } = await admin
    .from("tasks")
    .select("*")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const tasks = (taskRows ?? []) as Task[];

  const { data: auditRows } = await admin
    .from("audit_logs")
    .select("*")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const audit = (auditRows ?? []) as AuditLog[];

  const stats = await getProjectStats(admin, project);

  return (
    <div className="mx-auto max-w-7xl">
      <ProjectWorkspace
        project={project}
        tasks={tasks}
        audit={audit}
        stats={stats}
        n8nBaseUrl={n8nBaseUrl()}
      />
    </div>
  );
}
