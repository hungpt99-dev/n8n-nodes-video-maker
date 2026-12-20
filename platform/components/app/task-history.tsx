"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Image as ImageIcon, RefreshCw, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TaskStatusBadge } from "@/components/app/status-badge";
import { EmptyState } from "@/components/app/empty-state";
import type { ContentConfig, Task } from "@/lib/types";

export function TaskHistory({ tasks }: { tasks: Task[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function action(task: Task, kind: "retry" | "thumbnail") {
    setBusyId(task.id);
    try {
      const response = await fetch(`/api/tasks/${task.id}/${kind}`, { method: "POST" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Thao tác thất bại.");
      toast.success(kind === "retry" ? "Đã tạo lại task." : "Đã tạo ảnh bìa.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Thao tác thất bại.");
    } finally {
      setBusyId(null);
    }
  }

  if (tasks.length === 0) {
    return (
      <EmptyState
        title="Chưa có task nào"
        description="Tạo video ngay hoặc nhập hàng loạt để bắt đầu dự án."
      />
    );
  }

  return (
    <div className="grid gap-3">
      {tasks.map((task) => {
        const media = task.thumbnail_url ?? task.video_url;
        return (
          <Card key={task.id}>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-[180px_1fr_auto]">
              <div className="relative aspect-video overflow-hidden rounded-md bg-muted">
                {media ? (
                  task.video_url && !task.thumbnail_url ? (
                    <video
                      src={task.video_url}
                      preload="none"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <img
                      src={media}
                      alt="Cover"
                      className="h-full w-full object-cover"
                    />
                  )
                ) : (
                  <div className="grid h-full w-full place-items-center text-muted-foreground">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                )}
                <div className="absolute left-1 top-1">
                  <TaskStatusBadge status={task.status} />
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium">
                    {(() => {
                    const config = task.payload?.config as ContentConfig | undefined;
                    return config?.topic || "Video";
                  })()}
                  </p>
                  <span className="text-xs text-muted-foreground">
                    {new Date(task.created_at).toLocaleString("vi-VN")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {
                    (() => {
                      const config = task.payload?.config as ContentConfig | undefined;
                      return config?.products?.length ?? 0;
                    })()
                  }{" "}
                  sản phẩm · attempt #{task.attempts ?? 0}
                </p>
                {task.error ? (
                  <p className="mt-2 whitespace-pre-wrap rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                    {task.error}
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  {task.video_url ? (
                    <Button asChild variant="outline" size="sm">
                      <a href={task.video_url} target="_blank" rel="noreferrer">
                        <Video className="h-4 w-4" />
                        Xem video
                      </a>
                    </Button>
                  ) : null}
                  {task.status === "failed" || task.status === "approved" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === task.id}
                      onClick={() => void action(task, "retry")}
                    >
                      <RefreshCw className="h-4 w-4" />
                      Tạo lại
                    </Button>
                  ) : null}
                  {task.video_url ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === task.id}
                      onClick={() => void action(task, "thumbnail")}
                    >
                      <ImageIcon className="h-4 w-4" />
                      Ảnh bìa
                    </Button>
                  ) : null}
                  {task.status === "awaiting_review" ? (
                    <Button asChild size="sm">
                      <a href="/review">Đi duyệt</a>
                    </Button>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
