"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Play, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ProjectStatusBadge, TaskStatusBadge } from "@/components/app/status-badge";
import { StatsCards } from "@/components/app/stats-cards";
import { ContentSettingsForm } from "@/components/app/content-settings-form";
import { ScheduleForm } from "@/components/app/schedule-form";
import { PublishTargetsForm } from "@/components/app/publish-targets-form";
import { ApprovalPolicyCard } from "@/components/app/approval-policy-card";
import { N8nFlowCard } from "@/components/app/n8n-flow-card";
import { TaskHistory } from "@/components/app/task-history";
import { AuditLog } from "@/components/app/audit-log";
import { BatchUpload } from "@/components/app/batch-upload";
import { describeSchedule, nextRun } from "@/lib/schedule";
import type { AuditLog as AuditLogType, Project, ProjectStats, Task } from "@/lib/types";

export function ProjectWorkspace({
  project,
  tasks,
  audit,
  stats,
  n8nBaseUrl,
}: {
  project: Project;
  tasks: Task[];
  audit: AuditLogType[];
  stats: ProjectStats;
  n8nBaseUrl: string;
}) {
  const router = useRouter();
  const [generating, setGenerating] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);

  const preview = (() => {
    try {
      return describeSchedule(project.schedule_cron, project.timezone);
    } catch {
      return "Cron không hợp lệ.";
    }
  })();

  const next = (() => {
    try {
      return nextRun(project.schedule_cron, project.timezone);
    } catch {
      return null;
    }
  })();

  async function generateNow() {
    setGenerating(true);
    try {
      const response = await fetch(`/api/projects/${project.id}/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId: project.id }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không gửi được yêu cầu render.");
      toast.success("Đã gửi yêu cầu render. Theo dõi ở tab Lịch sử.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không gửi được yêu cầu render.");
    } finally {
      setGenerating(false);
    }
  }

  const openN8n =
    project.n8n_workflow_url ||
    (project.n8n_workflow_id && n8nBaseUrl
      ? `${n8nBaseUrl}/workflow/${project.n8n_workflow_id}`
      : "");

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-semibold">{project.name}</h1>
            <ProjectStatusBadge status={project.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {project.description ?? "Chưa có mô tả"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {preview} · Next: {next ? next.toLocaleString("vi-VN") : "—"} · Last:{" "}
            {project.last_run_at
              ? new Date(project.last_run_at).toLocaleString("vi-VN")
              : "chưa chạy"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={generateNow} disabled={generating}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Tạo video ngay
          </Button>
          <Button variant="outline" onClick={() => setBatchOpen(true)}>
            <Upload className="h-4 w-4" />
            Nhập hàng loạt
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Tổng quan</TabsTrigger>
          <TabsTrigger value="content">Nội dung</TabsTrigger>
          <TabsTrigger value="schedule">Lịch chạy</TabsTrigger>
          <TabsTrigger value="publish">Đăng tải</TabsTrigger>
          <TabsTrigger value="approval">Duyệt</TabsTrigger>
          <TabsTrigger value="n8n">n8n flow</TabsTrigger>
          <TabsTrigger value="history">Lịch sử & audit</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 mt-4">
          <StatsCards stats={stats} />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-normal text-muted-foreground">
                  Chính sách duyệt
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-medium">
                  {project.approval_policy === "manual" ? "Manual review" : "Auto publish"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {project.approval_policy === "manual"
                    ? "Chờ con người duyệt trước khi đăng."
                    : "Đăng tự động sau khi render."}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-normal text-muted-foreground">
                  Mục tiêu đăng tải
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1">
                {(project.publish_targets ?? []).length === 0 ? (
                  <span className="text-xs text-muted-foreground">Chưa chọn</span>
                ) : (
                  project.publish_targets.map((target) => (
                    <Badge key={target.type} variant={target.enabled ? "default" : "outline"}>
                      {target.type === "tiktok" ? "TikTok" : "YouTube"}
                      {target.enabled ? "" : " (tắt)"}
                    </Badge>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-normal text-muted-foreground">
                  Workflow n8n
                </CardTitle>
              </CardHeader>
              <CardContent className="min-w-0">
                <p className="truncate font-mono text-xs">
                  {project.n8n_workflow_id ?? "Chưa đặt"}
                </p>
                {openN8n ? (
                  <a
                    href={openN8n}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-primary underline-offset-4 hover:underline"
                  >
                    Mở trong n8n
                  </a>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-normal text-muted-foreground">
                  Trạng thái gần nhất
                </CardTitle>
              </CardHeader>
              <CardContent>
                {tasks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Chưa có task.</p>
                ) : (
                  <>
                    <TaskStatusBadge status={tasks[0].status} />
                    <p className="mt-2 text-xs text-muted-foreground">
                      {new Date(tasks[0].created_at).toLocaleString("vi-VN")}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="content" className="mt-4">
          <ContentSettingsForm project={project} />
        </TabsContent>

        <TabsContent value="schedule" className="mt-4">
          <ScheduleForm project={project} />
        </TabsContent>

        <TabsContent value="publish" className="mt-4">
          <PublishTargetsForm project={project} />
        </TabsContent>

        <TabsContent value="approval" className="mt-4">
          <ApprovalPolicyCard project={project} />
        </TabsContent>

        <TabsContent value="n8n" className="mt-4">
          <N8nFlowCard project={project} n8nBaseUrl={n8nBaseUrl} />
        </TabsContent>

        <TabsContent value="history" className="mt-4 grid gap-4">
          <div>
            <h2 className="mb-2 text-base font-semibold">Lịch sử task</h2>
            <TaskHistory tasks={tasks} />
          </div>
          <div>
            <h2 className="mb-2 text-base font-semibold">Nhật ký audit</h2>
            <AuditLog logs={audit} />
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={batchOpen} onOpenChange={setBatchOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nhập hàng loạt</DialogTitle>
            <DialogDescription>
              Tải lên CSV/JSON để tạo nhiều task. CSV có cột batch/group để gom sản phẩm
              vào một task; nếu không có, mỗi dòng là một task.
            </DialogDescription>
          </DialogHeader>
          <BatchUpload
            projectId={project.id}
            onSuccess={() => setBatchOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
