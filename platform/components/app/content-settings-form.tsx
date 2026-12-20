"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AudioLines } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { parseProducts, serializeProducts } from "@/lib/products";
import type { ContentConfig, Project } from "@/lib/types";
import { TtsPanel } from "./tts-panel";

export function ContentSettingsForm({ project }: { project: Project }) {
  const router = useRouter();
  const config = project.content_config;
  const [topic, setTopic] = useState(config.topic ?? "");
  const [productsText, setProductsText] = useState(serializeProducts(config.products));
  const [aspectRatio, setAspectRatio] = useState(config.aspectRatio);
  const [kenBurns, setKenBurns] = useState(config.kenBurns);
  const [voiceStyle, setVoiceStyle] = useState(config.voiceStyle ?? "");
  const [scriptPrompt, setScriptPrompt] = useState(config.scriptPrompt ?? "");
  const [watermarkEnabled, setWatermarkEnabled] = useState(config.watermarkEnabled ?? false);
  const [watermarkUrl, setWatermarkUrl] = useState(config.watermarkUrl ?? "");
  const [textOverlayEnabled, setTextOverlayEnabled] = useState(config.textOverlayEnabled ?? false);
  const [textOverlay, setTextOverlay] = useState(config.textOverlay ?? "");
  const [audioUrl, setAudioUrl] = useState(config.audioUrl ?? "");
  const [topN, setTopN] = useState(config.topN ? String(config.topN) : "");
  const [includeOrder, setIncludeOrder] = useState(config.includeOrderInOverlay ?? false);
  const [defaultDuration, setDefaultDuration] = useState(
    config.defaultImageDuration ? String(config.defaultImageDuration) : "3"
  );
  const [transition, setTransition] = useState(config.transition ?? "fade");
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;

    try {
      const products = parseProducts(productsText);
      const contentConfig: ContentConfig = {
        topic: topic || undefined,
        products,
        aspectRatio,
        kenBurns,
        voiceStyle: voiceStyle || undefined,
        scriptPrompt: scriptPrompt || undefined,
        watermarkEnabled,
        watermarkUrl: watermarkEnabled && watermarkUrl ? watermarkUrl : undefined,
        textOverlayEnabled,
        textOverlay: textOverlayEnabled && textOverlay ? textOverlay : undefined,
        audioUrl: audioUrl || undefined,
        topN: topN ? Number(topN) : undefined,
        includeOrderInOverlay: includeOrder,
        defaultImageDuration: Number(defaultDuration) || 3,
        transition,
      };

      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content_config: contentConfig }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không lưu được cài đặt.");

      toast.success("Đã lưu cài đặt nội dung.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được cài đặt.");
    }
  }

  return (
    <form onSubmit={save} className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="topic">Chủ đề / script</Label>
          <Textarea
            id="topic"
            maxLength={500}
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="Chủ đề hoặc script nội dung"
          />
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="products">Sản phẩm (tên | URL ảnh | URL affiliate)</Label>
          <Textarea
            id="products"
            rows={7}
            value={productsText}
            onChange={(event) => setProductsText(event.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">
            Thứ tự dòng là thứ tự xuất hiện. Có thể dùng Top-N để chỉ lấy vài sản phẩm đầu.
          </p>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="aspect">Tỉ lệ khung hình</Label>
          <Select value={aspectRatio} onValueChange={(value) => setAspectRatio(value as ContentConfig["aspectRatio"])}>
            <SelectTrigger id="aspect">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="9:16">9:16 dọc</SelectItem>
              <SelectItem value="1:1">1:1 vuông</SelectItem>
              <SelectItem value="16:9">16:9 ngang</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="voice">Voice style</Label>
          <Input
            id="voice"
            value={voiceStyle}
            maxLength={200}
            onChange={(event) => setVoiceStyle(event.target.value)}
            placeholder="Ví dụ: nam trầm, tự nhiên"
          />
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="script">Script prompt</Label>
          <Textarea
            id="script"
            maxLength={5000}
            value={scriptPrompt}
            onChange={(event) => setScriptPrompt(event.target.value)}
            placeholder="Gợi ý cho công cụ tạo script/nội dung (nếu workflow của bạn dùng)"
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="topN">Top-N sản phẩm (để trống = tất cả)</Label>
          <Input
            id="topN"
            type="number"
            min={1}
            max={100}
            value={topN}
            onChange={(event) => setTopN(event.target.value)}
            placeholder="5"
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="duration">Thời lượng mỗi ảnh (giây)</Label>
          <Input
            id="duration"
            type="number"
            min={0.1}
            step={0.1}
            value={defaultDuration}
            onChange={(event) => setDefaultDuration(event.target.value)}
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="transition">Chuyển cảnh</Label>
          <Select
            value={transition}
            onValueChange={(value: string) =>
              setTransition(value as "none" | "fade" | "dissolve")
            }
          >
            <SelectTrigger id="transition">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              <SelectItem value="fade">Fade</SelectItem>
              <SelectItem value="dissolve">Dissolve</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div>
            <p className="text-sm font-medium">Ken Burns</p>
            <p className="text-xs text-muted-foreground"> hiệu ứng pan/zoom nhẹ</p>
          </div>
          <Switch checked={kenBurns} onCheckedChange={setKenBurns} />
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div>
            <p className="text-sm font-medium">Text overlay</p>
            <p className="text-xs text-muted-foreground"> hiển thị overlay lên video</p>
          </div>
          <Switch checked={textOverlayEnabled} onCheckedChange={setTextOverlayEnabled} />
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="text-overlay">Nội dung text overlay</Label>
          <Textarea
            id="text-overlay"
            maxLength={2000}
            value={textOverlay}
            onChange={(event) => setTextOverlay(event.target.value)}
            disabled={!textOverlayEnabled}
            placeholder="Để trống để dùng chủ đề hoặc danh sách sản phẩm"
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="watermark-url">Watermark URL</Label>
          <Input
            id="watermark-url"
            value={watermarkUrl}
            onChange={(event) => setWatermarkUrl(event.target.value)}
            disabled={!watermarkEnabled}
            placeholder="https://.../logo.png"
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div>
            <p className="text-sm font-medium">Watermark</p>
            <p className="text-xs text-muted-foreground"> thêm logo lên video</p>
          </div>
          <Switch checked={watermarkEnabled} onCheckedChange={setWatermarkEnabled} />
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="audio-url">Audio URL (TTS)</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="audio-url"
              value={audioUrl}
              onChange={(event) => setAudioUrl(event.target.value)}
              placeholder="https://.../voice.mp3"
              className="flex-1"
            />
            <TtsPanel
              text={topic || formTopicFallback(scriptPrompt)}
              audioUrl={audioUrl}
              onAudioUrl={setAudioUrl}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={includeOrder}
            onChange={(event) => setIncludeOrder(event.target.checked)}
          />
          Ghi số thứ tự sản phẩm vào overlay
        </label>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          Lưu cài đặt
        </Button>
      </div>
    </form>
  );
}

function formTopicFallback(script: string): string {
  return script.slice(0, 500);
}
