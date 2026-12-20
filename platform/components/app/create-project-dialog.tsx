"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { parseProducts } from "@/lib/products";
import { describeSchedule, nextRun } from "@/lib/schedule";
import type { ApprovalPolicy, AspectRatio } from "@/lib/types";

const timezones = [
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "UTC",
  "Europe/London",
  "America/New_York",
];

const aspectLabels: Record<AspectRatio, string> = {
  "9:16": "9:16 dọc",
  "1:1": "1:1 vuông",
  "16:9": "16:9 ngang",
};

export function CreateProjectDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    workflowId: "",
    workflowUrl: "",
    cron: "0 9 * * 1,3,5",
    timezone: "Asia/Ho_Chi_Minh",
    topic: "",
    products: "",
    aspectRatio: "9:16" as AspectRatio,
    kenBurns: false,
    approvalPolicy: "manual" as ApprovalPolicy,
    tiktok: true,
    youtube: false,
  });

  const update = (key: keyof typeof form, value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;

    try {
      const products = parseProducts(form.products);
      const contentConfig = {
        topic: form.topic || undefined,
        products,
        aspectRatio: form.aspectRatio,
        kenBurns: form.kenBurns,
        voiceStyle: "",
        textOverlayEnabled: false,
        topN: undefined,
      };

      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          description: form.description || null,
          n8n_workflow_id: form.workflowId || null,
          n8n_workflow_url: form.workflowUrl || null,
          schedule_cron: form.cron,
          timezone: form.timezone,
          content_config: contentConfig,
          publish_targets: [
            { type: "tiktok", enabled: form.tiktok },
            { type: "youtube", enabled: form.youtube },
          ],
          approval_policy: form.approvalPolicy,
          status: "active",
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "Không tạo được dự án.");
      }

      toast.success("Đã tạo dự án.");
      setOpen(false);
      router.push(`/projects/${data.id}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tạo được dự án.");
    }
  }

  const preview = describeSchedule(form.cron, form.timezone);
  const next = nextRun(form.cron, form.timezone);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Dự án mới
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Tạo dự án mới</DialogTitle>
            <DialogDescription>
              Cài đặt pipeline, lịch chạy và n8n flow cho dự án. Bạn có thể chỉnh sau.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="project-name">Tên dự án *</Label>
                <Input
                  id="project-name"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                  placeholder="Ví dụ: Chương trình giới thiệu sản phẩm"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="project-cron">Cron *</Label>
                <Input
                  id="project-cron"
                  required
                  value={form.cron}
                  onChange={(event) => update("cron", event.target.value)}
                  placeholder="0 9 * * 1,3,5"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="project-tz">Timezone *</Label>
                <Select
                  value={form.timezone}
                  onValueChange={(value) => update("timezone", value)}
                >
                  <SelectTrigger id="project-tz">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {timezones.map((zone) => (
                      <SelectItem key={zone} value={zone}>
                        {zone}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="project-ratio">Tỉ lệ khung hình</Label>
                <Select
                  value={form.aspectRatio}
                  onValueChange={(value) => update("aspectRatio", value)}
                >
                  <SelectTrigger id="project-ratio">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(aspectLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="project-workflow-id">Workflow ID n8n</Label>
                <Input
                  id="project-workflow-id"
                  value={form.workflowId}
                  onChange={(event) => update("workflowId", event.target.value)}
                  placeholder="Nhập ID workflow n8n"
                />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="project-workflow-url">Workflow URL n8n</Label>
                <Input
                  id="project-workflow-url"
                  value={form.workflowUrl}
                  onChange={(event) => update("workflowUrl", event.target.value)}
                  placeholder="https://n8n.home.arpa/workflow/<id>"
                />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="project-description">Mô tả</Label>
                <Textarea
                  id="project-description"
                  maxLength={2000}
                  value={form.description}
                  onChange={(event) => update("description", event.target.value)}
                  placeholder="Mô tả ngắn về dự án (không bắt buộc)"
                />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="project-topic">Chủ đề / script</Label>
                <Textarea
                  id="project-topic"
                  maxLength={500}
                  value={form.topic}
                  onChange={(event) => update("topic", event.target.value)}
                  placeholder="Chủ đề hoặc script nội dung"
                />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="project-products">Sản phẩm (mỗi dòng: tên | URL ảnh | URL affiliate)</Label>
                <Textarea
                  id="project-products"
                  required
                  rows={6}
                  value={form.products}
                  onChange={(event) => update("products", event.target.value)}
                  placeholder={"Áo thun | https://example.com/ao.jpg | https://shop.example.com/ao\nQuạt | https://example.com/quat.jpg"}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border p-3">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.kenBurns}
                  onCheckedChange={(checked) => update("kenBurns", checked)}
                />
                Ken Burns
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.tiktok}
                  onCheckedChange={(checked) => update("tiktok", checked)}
                />
                TikTok
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.youtube}
                  onCheckedChange={(checked) => update("youtube", checked)}
                />
                YouTube Shorts
              </label>
              <div className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="policy"
                  checked={form.approvalPolicy === "manual"}
                  onChange={() => update("approvalPolicy", "manual")}
                />
                Manual review
              </div>
              <div className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="policy"
                  checked={form.approvalPolicy === "auto"}
                  onChange={() => update("approvalPolicy", "auto")}
                />
                Auto publish
              </div>
            </div>

            <div className="rounded-lg bg-muted/50 p-3 text-sm">
              <p className="font-medium">{preview}</p>
              <p className="text-muted-foreground">
                Lần chạy tiếp theo: {next.toLocaleString("vi-VN")}
              </p>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Đang tạo..." : "Tạo dự án"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
