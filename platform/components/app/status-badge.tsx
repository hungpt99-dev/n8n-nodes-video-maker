import type { ProjectStatus, TaskStatus } from "@/lib/types";
import { Badge } from "@/components/ui/badge";

const taskLabels: Record<TaskStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" }> = {
  queued: { label: "Đang chờ", variant: "secondary" },
  rendering: { label: "Đang render", variant: "default" },
  awaiting_review: { label: "Chờ duyệt", variant: "warning" },
  approved: { label: "Đã duyệt", variant: "success" },
  rejected: { label: "Đã từ chối", variant: "destructive" },
  published: { label: "Đã đăng", variant: "success" },
  failed: { label: "Thất bại", variant: "destructive" },
};

const projectLabels: Record<ProjectStatus, string> = {
  active: "Hoạt động",
  paused: "Tạm dừng",
  archived: "Lưu trữ",
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const meta = taskLabels[status] ?? { label: status, variant: "outline" as const };
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge variant={status === "active" ? "success" : status === "paused" ? "warning" : "outline"}>{projectLabels[status]}</Badge>;
}

export function DecisionBadge({ decision }: { decision: string }) {
  const labels: Record<string, string> = {
    approve: "Duyệt",
    reject: "Từ chối",
    edit: "Sửa",
  };
  return <Badge variant={decision === "approve" ? "success" : decision === "reject" ? "destructive" : "warning"}>{labels[decision] ?? decision}</Badge>;
}
