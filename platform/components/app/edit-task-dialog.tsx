"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { parseProducts, serializeProducts } from "@/lib/products";
import type { ContentConfig, TaskWithProject } from "@/lib/types";

export function EditTaskDialog({
  task,
  open,
  onOpenChange,
  onSaved,
}: {
  task: TaskWithProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (config: ContentConfig) => void;
}) {
  const base =
    (task.payload?.config as ContentConfig | undefined) ??
    task.projects?.content_config ??
    { products: [], aspectRatio: "9:16" as const, kenBurns: false };

  const [topic, setTopic] = useState(base.topic ?? "");
  const [productsText, setProductsText] = useState(serializeProducts(base.products));
  const [aspectRatio, setAspectRatio] = useState(base.aspectRatio);
  const [kenBurns, setKenBurns] = useState(base.kenBurns);
  const [voiceStyle, setVoiceStyle] = useState(base.voiceStyle ?? "");
  const [watermarkEnabled, setWatermarkEnabled] = useState(base.watermarkEnabled ?? false);
  const [watermarkUrl, setWatermarkUrl] = useState(base.watermarkUrl ?? "");
  const [textOverlayEnabled, setTextOverlayEnabled] = useState(base.textOverlayEnabled ?? false);
  const [textOverlay, setTextOverlay] = useState(base.textOverlay ?? "");
  const [audioUrl, setAudioUrl] = useState(base.audioUrl ?? "");
  const [topN, setTopN] = useState(base.topN ? String(base.topN) : "");

  useEffect(() => {
    if (!open) return;
    setTopic(base.topic ?? "");
    setProductsText(serializeProducts(base.products));
    setAspectRatio(base.aspectRatio);
    setKenBurns(base.kenBurns);
    setVoiceStyle(base.voiceStyle ?? "");
    setWatermarkEnabled(base.watermarkEnabled ?? false);
    setWatermarkUrl(base.watermarkUrl ?? "");
    setTextOverlayEnabled(base.textOverlayEnabled ?? false);
    setTextOverlay(base.textOverlay ?? "");
    setAudioUrl(base.audioUrl ?? "");
    setTopN(base.topN ? String(base.topN) : "");
  }, [open, task.id]);

  function submit() {
    try {
      const products = parseProducts(productsText);
      const config: ContentConfig = {
        topic: topic || undefined,
        products,
        aspectRatio,
        kenBurns,
        voiceStyle: voiceStyle || undefined,
        watermarkEnabled,
        watermarkUrl: watermarkEnabled && watermarkUrl ? watermarkUrl : undefined,
        textOverlayEnabled,
        textOverlay: textOverlayEnabled && textOverlay ? textOverlay : undefined,
        audioUrl: audioUrl || undefined,
        topN: topN ? Number(topN) : undefined,
      };
      onSaved(config);
      toast.success("Đã cập nhật nội dung. Đang render lại...");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nội dung không hợp lệ.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Sửa nội dung và render lại</DialogTitle>
          <DialogDescription>
            Thay đổi sẽ tạo một task render mới và giữ lịch sử duyệt.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="grid gap-2">
            <Label htmlFor="edit-topic">Chủ đề / script</Label>
            <Textarea
              id="edit-topic"
              maxLength={500}
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-products">Sản phẩm (tên | URL ảnh | URL affiliate)</Label>
            <Textarea
              id="edit-products"
              rows={6}
              value={productsText}
              onChange={(event) => setProductsText(event.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label>Tỉ lệ</Label>
              <Select value={aspectRatio} onValueChange={(value) => setAspectRatio(value as ContentConfig["aspectRatio"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="9:16">9:16</SelectItem>
                  <SelectItem value="1:1">1:1</SelectItem>
                  <SelectItem value="16:9">16:9</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-topN">Top-N</Label>
              <Input
                id="edit-topN"
                type="number"
                min={1}
                value={topN}
                onChange={(event) => setTopN(event.target.value)}
                placeholder="Tất cả"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-audio">Audio URL</Label>
              <Input
                id="edit-audio"
                value={audioUrl}
                onChange={(event) => setAudioUrl(event.target.value)}
                placeholder="https://.../voice.mp3"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={kenBurns} onCheckedChange={setKenBurns} />
              Ken Burns
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={watermarkEnabled} onCheckedChange={setWatermarkEnabled} />
              Watermark
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={textOverlayEnabled} onCheckedChange={setTextOverlayEnabled} />
              Text overlay
            </label>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-watermark">Watermark URL</Label>
            <Input
              id="edit-watermark"
              value={watermarkUrl}
              onChange={(event) => setWatermarkUrl(event.target.value)}
              disabled={!watermarkEnabled}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-overlay">Text overlay</Label>
            <Textarea
              id="edit-overlay"
              maxLength={2000}
              value={textOverlay}
              onChange={(event) => setTextOverlay(event.target.value)}
              disabled={!textOverlayEnabled}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-voice">Voice style</Label>
            <Input
              id="edit-voice"
              value={voiceStyle}
              maxLength={200}
              onChange={(event) => setVoiceStyle(event.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button type="button" onClick={submit}>
            Lưu và render lại
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
