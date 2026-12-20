import type { AdminClient } from "./supabase/admin";
import { nextRun } from "./schedule";
import type { Project, ProjectStats, Task, TaskStatus } from "./types";

const STATUSES: TaskStatus[] = [
  "queued",
  "rendering",
  "awaiting_review",
  "approved",
  "rejected",
  "published",
  "failed",
];

export function computeStats(
  tasks: Array<Pick<Task, "status">>,
  project: Pick<Project, "last_run_at" | "schedule_cron" | "timezone">
): ProjectStats {
  const counts: Record<TaskStatus, number> = {
    queued: 0,
    rendering: 0,
    awaiting_review: 0,
    approved: 0,
    rejected: 0,
    published: 0,
    failed: 0,
  };

  for (const task of tasks) counts[task.status] += 1;

  const total = tasks.length;
  const completed = counts.approved + counts.published;
  const successRate = total === 0 ? 0 : Math.round((completed / total) * 100);

  let nextRunAt: string | null = null;
  try {
    nextRunAt = nextRun(project.schedule_cron, project.timezone).toISOString();
  } catch {
    nextRunAt = null;
  }

  return {
    total,
    queued: counts.queued,
    rendering: counts.rendering,
    awaitingReview: counts.awaiting_review,
    approved: counts.approved,
    rejected: counts.rejected,
    published: counts.published,
    failed: counts.failed,
    lastRunAt: project.last_run_at,
    nextRunAt,
    successRate,
  };
}

export async function getProjectStats(
  admin: AdminClient,
  project: Project
): Promise<ProjectStats> {
  const statuses = STATUSES;
  const counts: Record<TaskStatus, number> = {
    queued: 0,
    rendering: 0,
    awaiting_review: 0,
    approved: 0,
    rejected: 0,
    published: 0,
    failed: 0,
  };

  for (const status of statuses) {
    const { count, error } = await admin
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("project_id", project.id)
      .eq("status", status);
    if (!error) counts[status] = count ?? 0;
  }

  const total = statuses.reduce((sum, status) => sum + counts[status], 0);
  const successRate =
    total === 0 ? 0 : Math.round(((counts.approved + counts.published) / total) * 100);

  let nextRunAt: string | null = null;
  try {
    nextRunAt = nextRun(project.schedule_cron, project.timezone).toISOString();
  } catch {
    nextRunAt = null;
  }

  return {
    total,
    queued: counts.queued,
    rendering: counts.rendering,
    awaitingReview: counts.awaiting_review,
    approved: counts.approved,
    rejected: counts.rejected,
    published: counts.published,
    failed: counts.failed,
    lastRunAt: project.last_run_at,
    nextRunAt,
    successRate,
  };
}
