"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, ExternalLink, Pause, Play, Trash2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProjectStatusBadge } from "@/components/app/status-badge";
import { CreateProjectDialog } from "@/components/app/create-project-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { describeSchedule, nextRun } from "@/lib/schedule";
import type { Project, ProjectStats } from "@/lib/types";

export interface ProjectWithMeta extends Project {
  stats: ProjectStats;
  nextRunAt: string | null;
}

export function ProjectsList({
  projects,
  n8nBaseUrl,
}: {
  projects: ProjectWithMeta[];
  n8nBaseUrl: string;
}) {
  const router = useRouter();

  async function updateStatus(project: ProjectWithMeta, status: "active" | "paused" | "archived") {
    const response = await fetch(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      toast.error(data?.error ?? "Không cập nhật được dự án.");
      return;
    }
    toast.success(status === "active" ? "Đã tiếp tục." : status === "paused" ? "Đã tạm dừng." : "Đã lưu trữ.");
    router.refresh();
  }

  async function duplicate(project: ProjectWithMeta) {
    const response = await fetch(`/api/projects/${project.id}/duplicate`, {
      method: "POST",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      toast.error(data?.error ?? "Không nhân bản được dự án.");
      return;
    }
    toast.success("Đã nhân bản dự án.");
    router.push(`/projects/${data.id}`);
    router.refresh();
  }

  async function remove(project: ProjectWithMeta) {
    if (!window.confirm(`Xoá vĩnh viễn dự án "${project.name}" và tất cả task?`)) return;
    const response = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      toast.error(data?.error ?? "Không xoá được dự án.");
      return;
    }
    toast.success("Đã xoá dự án.");
    router.refresh();
  }

  if (projects.length === 0) {
    return (
      <EmptyState
        title="Chưa có dự án"
        description="Tạo dự án đầu tiên để tự động hoá quy trình làm video."
      >
        <CreateProjectDialog />
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {projects.map((project) => {
        const openN8n =
          project.n8n_workflow_url ||
          (project.n8n_workflow_id && n8nBaseUrl
            ? `${n8nBaseUrl}/workflow/${project.n8n_workflow_id}`
            : "");
        const preview = (() => {
          try {
            return describeSchedule(project.schedule_cron, project.timezone);
          } catch {
            return "Cron không hợp lệ.";
          }
        })();

        return (
          <Card key={project.id} className="flex flex-col">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="truncate">{project.name}</CardTitle>
                <ProjectStatusBadge status={project.status} />
              </div>
              <p className="line-clamp-2 text-sm text-muted-foreground">
                {project.description ?? "Chưa có mô tả"}
              </p>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div>
                <p className="font-medium">{preview}</p>
                <p className="text-xs text-muted-foreground">
                  Next:{" "}
                  {project.nextRunAt
                    ? new Date(project.nextRunAt).toLocaleString("vi-VN")
                    : "—"}
                </p>
              </div>

              <p className="text-xs text-muted-foreground">
                {project.stats.total} task · {project.stats.published} đã đăng ·{" "}
                {project.stats.awaitingReview} chờ duyệt · {project.stats.failed} lỗi
              </p>

              <p className="text-xs text-muted-foreground">
                Last run:{" "}
                {project.last_run_at
                  ? new Date(project.last_run_at).toLocaleString("vi-VN")
                  : "chưa chạy"}
              </p>

              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <a href={`/projects/${project.id}`}>Mở</a>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void updateStatus(project, project.status === "active" ? "paused" : "active")
                  }
                >
                  {project.status === "active" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {project.status === "active" ? "Tạm dừng" : "Tiếp tục"}
                </Button>
                {openN8n ? (
                  <Button size="sm" variant="outline" asChild>
                    <a href={openN8n} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" />
                      n8n
                    </a>
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={() => void duplicate(project)}>
                  <RotateCw className="h-4 w-4" />
                  Nhân bản
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void remove(project)}
                  aria-label="Xoá dự án"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
