import type { AdminClient } from "./supabase/admin";
import { logger } from "./logger";
import type { AuditLog } from "./types";

export interface AuditEntry {
  projectId?: string | null;
  taskId?: string | null;
  actor?: string | null;
  actorEmail?: string | null;
  action: string;
  meta?: Record<string, unknown> | null;
}

export async function audit(
  admin: AdminClient,
  entry: AuditEntry
): Promise<void> {
  const { error } = await admin.from("audit_logs").insert({
    project_id: entry.projectId ?? null,
    task_id: entry.taskId ?? null,
    actor: entry.actor ?? null,
    actor_email: entry.actorEmail ?? null,
    action: entry.action,
    meta: entry.meta ?? null,
  });

  if (error) {
    logger.error("audit log insert failed", { action: entry.action, message: error.message });
  }
}

export type { AuditLog };
