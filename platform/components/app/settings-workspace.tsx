"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

interface SettingsResponse {
  settings: Record<string, unknown>;
  profile: {
    notifications?: {
      emailAddress?: string;
      notifyOnReview?: boolean;
      notifyOnPublish?: boolean;
    } | null;
  };
}

export function SettingsWorkspace() {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    n8nBaseUrl: "",
    ttsProvider: "none",
    vbeeApiUrl: "",
    vbeeVoiceId: "",
    defaultTimezone: "Asia/Ho_Chi_Minh",
    notificationEmail: "",
    telegramBotToken: "",
    tiktokAccessToken: "",
    youtubeAccessToken: "",
    notifyOnReview: true,
    notifyOnPublish: true,
  });

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/settings");
      const body = (await response.json().catch(() => null)) as
        | SettingsResponse
        | { error?: string }
        | null;
      if (!response.ok) {
        throw new Error((body as { error?: string } | null)?.error ?? "Không tải được cài đặt.");
      }
      const next = body as SettingsResponse;
      const settings = next.settings;
      const text = (key: string) =>
        typeof settings[key] === "string" ? (settings[key] as string) : "";
      setData(next);
      setForm({
        n8nBaseUrl: text("n8nBaseUrl"),
        ttsProvider: (text("ttsProvider") as "vbee" | "edge" | "none") || "none",
        vbeeApiUrl: text("vbeeApiUrl"),
        vbeeVoiceId: text("vbeeVoiceId"),
        defaultTimezone: text("defaultTimezone") || "Asia/Ho_Chi_Minh",
        notificationEmail: next.profile.notifications?.emailAddress ?? "",
        telegramBotToken: "",
        tiktokAccessToken: "",
        youtubeAccessToken: "",
        notifyOnReview: next.profile.notifications?.notifyOnReview ?? true,
        notifyOnPublish: next.profile.notifications?.notifyOnPublish ?? true,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tải được cài đặt.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const body = {
        n8nBaseUrl: form.n8nBaseUrl || undefined,
        ttsProvider: form.ttsProvider,
        vbeeApiUrl: form.vbeeApiUrl || undefined,
        vbeeVoiceId: form.vbeeVoiceId || undefined,
        defaultTimezone: form.defaultTimezone,
        notificationEmail: form.notificationEmail || undefined,
        telegramBotToken: form.telegramBotToken || undefined,
        tiktokAccessToken: form.tiktokAccessToken || undefined,
        youtubeAccessToken: form.youtubeAccessToken || undefined,
        notifyOnReview: form.notifyOnReview,
        notifyOnPublish: form.notifyOnPublish,
      };
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không lưu được cài đặt.");
      toast.success("Đã lưu cài đặt.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được cài đặt.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-3">
        <Card>
          <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang tải cài đặt...
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>n8n & xử lý</CardTitle>
          <CardDescription>
            Cấu hình dùng cho callback n8n và TTS. Để trống để dùng biến môi trường.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="n8n-base-url">N8N_BASE_URL</Label>
            <Input
              id="n8n-base-url"
              value={form.n8nBaseUrl}
              onChange={(event) => update("n8nBaseUrl", event.target.value)}
              placeholder="https://n8n.home.arpa"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="tts-provider">TTS provider</Label>
            <Select
              value={form.ttsProvider}
              onValueChange={(value: string) => update("ttsProvider", value as "vbee" | "edge" | "none")}
            >
              <SelectTrigger id="tts-provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="vbee">Vbee</SelectItem>
                <SelectItem value="edge">Edge TTS</SelectItem>
                <SelectItem value="none">Tắt</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="vbee-api-url">Vbee API URL</Label>
            <Input
              id="vbee-api-url"
              value={form.vbeeApiUrl}
              onChange={(event) => update("vbeeApiUrl", event.target.value)}
              placeholder="https://api.vbee.ai/v3/tts"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="vbee-voice">Vbee voice ID</Label>
            <Input
              id="vbee-voice"
              value={form.vbeeVoiceId}
              onChange={(event) => update("vbeeVoiceId", event.target.value)}
              placeholder="vi-nam-270507"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mặc định & thông báo</CardTitle>
          <CardDescription>
            Timezone mặc định cho dự án mới và người nhận thông báo duyệt/đăng tải.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="default-timezone">Default timezone</Label>
            <Input
              id="default-timezone"
              value={form.defaultTimezone}
              onChange={(event) => update("defaultTimezone", event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="notification-email">Notification email</Label>
            <Input
              id="notification-email"
              type="email"
              value={form.notificationEmail}
              onChange={(event) => update("notificationEmail", event.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={form.notifyOnReview}
              onCheckedChange={(checked) => update("notifyOnReview", checked)}
            />
            Thông báo khi có video chờ duyệt
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={form.notifyOnPublish}
              onCheckedChange={(checked) => update("notifyOnPublish", checked)}
            />
            Thông báo khi đăng tải/thất bại
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Token tích hợp</CardTitle>
          <CardDescription>
            Giữ trống để không thay đổi. Giá trị đã đặt được che hiển thị.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="telegram-bot-token">Telegram bot token</Label>
            <Input
              id="telegram-bot-token"
              type="password"
              value={form.telegramBotToken}
              onChange={(event) => update("telegramBotToken", event.target.value)}
              placeholder={data?.settings.telegramBotToken ? "Đã đặt" : "Chưa đặt"}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="tiktok-token">TikTok access token</Label>
            <Input
              id="tiktok-token"
              type="password"
              value={form.tiktokAccessToken}
              onChange={(event) => update("tiktokAccessToken", event.target.value)}
              placeholder={data?.settings.tiktokAccessToken ? "Đã đặt" : "Chưa đặt"}
            />
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="youtube-token">YouTube access token</Label>
            <Input
              id="youtube-token"
              type="password"
              value={form.youtubeAccessToken}
              onChange={(event) => update("youtubeAccessToken", event.target.value)}
              placeholder={data?.settings.youtubeAccessToken ? "Đã đặt" : "Chưa đặt"}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Lưu cài đặt
        </Button>
      </div>
    </form>
  );
}
