"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ApprovalPolicy, Project } from "@/lib/types";

export function ApprovalPolicyCard({ project }: { project: Project }) {
  const router = useRouter();
  const [policy, setPolicy] = useState<ApprovalPolicy>(project.approval_policy);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approval_policy: policy }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không lưu chính sách duyệt.");
      toast.success("Đã lưu chính sách duyệt.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu chính sách duyệt.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label
          className={
            policy === "manual"
              ? "cursor-pointer rounded-lg border border-primary bg-primary/5 p-3"
              : "cursor-pointer rounded-lg border border-border p-3 hover:bg-muted/50"
          }
        >
          <input
            type="radio"
            name="approval-policy"
            className="sr-only"
            checked={policy === "manual"}
            onChange={() => setPolicy("manual")}
          />
          <p className="text-sm font-medium">Manual review</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Video chờ duyệt ở review queue trước khi đăng.
          </p>
        </label>
        <label
          className={
            policy === "auto"
              ? "cursor-pointer rounded-lg border border-primary bg-primary/5 p-3"
              : "cursor-pointer rounded-lg border border-border p-3 hover:bg-muted/50"
          }
        >
          <input
            type="radio"
            name="approval-policy"
            className="sr-only"
            checked={policy === "auto"}
            onChange={() => setPolicy("auto")}
          />
          <p className="text-sm font-medium">Auto publish</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Video được đăng ngay sau khi render, không qua duyệt.
          </p>
        </label>
      </div>

      <div className="flex justify-end">
        <Button type="button" onClick={save} disabled={saving}>
          Lưu chính sách
        </Button>
      </div>
    </div>
  );
}
