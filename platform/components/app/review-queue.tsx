"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Edit3, Keyboard, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TaskStatusBadge } from "@/components/app/status-badge";
import { EditTaskDialog } from "@/components/app/edit-task-dialog";
import { EmptyState } from "@/components/app/empty-state";
import type { ContentConfig, TaskWithProject } from "@/lib/types";

type Decision = "approve" | "reject" | "edit";

export function ReviewQueue({ tasks }: { tasks: TaskWithProject[] }) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(tasks[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const selected = useMemo(
    () => tasks.find((task) => task.id === selectedId) ?? tasks[0] ?? null,
    [tasks, selectedId]
  );

  async function decide(decision: Decision, editedConfig?: ContentConfig) {
    if (!selected || busy) return;
    if (decision === "reject" && !notes.trim()) {
      toast.error("Vui lòng nhập lý do từ chối.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`/api/tasks/${selected.id}/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          decision,
          notes: notes.trim() || undefined,
          editedConfig,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "Không lưu quyết định duyệt.");
      }

      toast.success(
        decision === "approve"
          ? "Đã duyệt và gửi đăng tải."
          : decision === "reject"
            ? "Đã từ chối task."
            : "Đã cập nhật nội dung và tạo task render lại."
      );
      setNotes("");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu quyết định duyệt.");
    } finally {
      setBusy(false);
    }
  }

  const decideRef = useRef(decide);
  decideRef.current = decide;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (editOpen) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          target.isContentEditable)
      ) {
        return;
      }
      if (busy) return;
      const key = event.key.toLowerCase();
      if (key === "a") {
        event.preventDefault();
        void decideRef.current("approve");
      } else if (key === "r") {
        event.preventDefault();
        void decideRef.current("reject");
      } else if (key === "e") {
        event.preventDefault();
        setEditOpen(true);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editOpen, busy]);

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="grid content-start gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">Hàng đợi duyệt</p>
          <span className="text-xs text-muted-foreground">{tasks.length} task</span>
        </div>

        {tasks.length === 0 ? (
          <EmptyState
            title="Hàng đợi trống"
            description="Các video chờ duyệt sẽ xuất hiện ở đây."
          />
        ) : (
          <div className="grid gap-2">
            {tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => setSelectedId(task.id)}
                className={
                  selected?.id === task.id
                    ? "flex gap-3 rounded-lg border border-primary bg-primary/5 p-2 text-left"
                    : "flex gap-3 rounded-lg border border-border p-2 text-left hover:bg-muted/50"
                }
              >
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-md bg-muted">
                  {task.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={task.thumbnail_url} alt="" className="h-full w-full object-cover" />
                  ) : task.video_url ? (
                    <video src={task.video_url} preload="none" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-[10px] text-muted-foreground">
                      No video
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">
                    {task.projects?.name ?? "Dự án"}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {
                      (task.payload?.config as ContentConfig | undefined)?.topic ??
                      "Video"
                    }
                  </p>
                  <TaskStatusBadge status={task.status} />
                </div>
              </button>
            ))}
          </div>
        )}

        <div className="mt-2 flex items-start gap-2 rounded-lg bg-muted/40 p-2 text-[11px] text-muted-foreground">
          <Keyboard className="mt-0.5 h-3 w-3" />
          <p>Nhấn A = duyệt, R = từ chối, E = sửa.</p>
        </div>
      </div>

      {selected ? (
        <div className="grid min-w-0 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
              <div>
                <CardTitle className="text-base">
                  {selected.projects?.name ?? "Dự án"}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {new Date(selected.created_at).toLocaleString("vi-VN")} · Task{" "}
                  {selected.id.slice(0, 8)}
                </p>
              </div>
              <TaskStatusBadge status={selected.status} />
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-[240px_1fr]">
              <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
                {selected.video_url ? (
                  <video
                    src={selected.video_url}
                    controls
                    preload="metadata"
                    className="h-full w-full object-contain"
                  />
                ) : selected.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selected.thumbnail_url}
                    alt="Cover"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center text-xs text-white/70">
                    Video chưa sẵn sàng
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {
                    (selected.payload?.config as ContentConfig | undefined)?.topic ??
                    "Không có chủ đề"
                  }
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {
                    (selected.payload?.config as ContentConfig | undefined)?.products
                      ?.length ?? 0
                  }{" "}
                  sản phẩm ·{" "}
                  {(selected.payload?.config as ContentConfig | undefined)?.aspectRatio ??
                    "9:16"}
                </p>
                {selected.error ? (
                  <p className="mt-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                    {selected.error}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Đánh giá</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="grid gap-2">
                <Label htmlFor="review-notes">Ghi chú</Label>
                <Textarea
                  id="review-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Ghi chú khi duyệt/từ chối. Bắt buộc với từ chối."
                  rows={3}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => void decide("approve")}
                  disabled={busy}
                >
                  <Check className="h-4 w-4" />
                  Duyệt
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => void decide("reject")}
                  disabled={busy}
                >
                  <X className="h-4 w-4" />
                  Từ chối
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setEditOpen(true)}
                  disabled={busy}
                >
                  <Edit3 className="h-4 w-4" />
                  Sửa & render lại
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Duyệt sẽ gửi task đến các mục tiêu đăng tải. Từ chối cần ghi chú.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {selected ? (
        <EditTaskDialog
          task={selected}
          open={editOpen}
          onOpenChange={setEditOpen}
          onSaved={(config) => void decide("edit", config)}
        />
      ) : null}
    </div>
  );
}
