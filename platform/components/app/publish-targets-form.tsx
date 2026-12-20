"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Project, PublishTarget, PublishTargetType } from "@/lib/types";

const labels: Record<PublishTargetType, string> = {
  tiktok: "TikTok",
  youtube: "YouTube Shorts",
};

export function PublishTargetsForm({ project }: { project: Project }) {
  const router = useRouter();
  const [targets, setTargets] = useState<PublishTarget[]>(
    project.publish_targets.length > 0
      ? project.publish_targets
      : [
          { type: "tiktok", enabled: false },
          { type: "youtube", enabled: false },
        ]
  );
  const [saving, setSaving] = useState(false);

  function update(target: PublishTargetType, changes: Partial<PublishTarget>) {
    setTargets((current) => {
      const existing = current.find((item) => item.type === target);
      if (existing) {
        return current.map((item) => (item.type === target ? { ...item, ...changes } : item));
      }
      return [...current, { type: target, enabled: false, ...changes }];
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publish_targets: targets }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không lưu được mục tiêu đăng tải.");
      toast.success("Đã lưu mục tiêu đăng tải.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được mục tiêu đăng tải.");
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3">
      {(["tiktok", "youtube"] as PublishTargetType[]).map((type) => {
        const target = targets.find((item) => item.type === type);
        return (
          <div key={type} className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Switch
                checked={target?.enabled ?? false}
                onCheckedChange={(checked) => update(type, { enabled: checked })}
              />
              <div>
                <p className="text-sm font-medium">{labels[type]}</p>
                <p className="text-xs text-muted-foreground">
                  {target?.enabled ? "Đăng tải khi được duyệt" : "Tắt"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor={`account-${type}`} className="whitespace-nowrap text-xs">
                Tài khoản
              </Label>
              <Input
                id={`account-${type}`}
                value={target?.accountId ?? ""}
                onChange={(event) => update(type, { accountId: event.target.value })}
                className="w-48"
                placeholder="@hoặc ID tài khoản"
              />
            </div>
          </div>
        );
      })}
      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          Lưu mục tiêu
        </Button>
      </div>
    </form>
  );
}
