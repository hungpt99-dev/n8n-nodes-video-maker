"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function TtsPanel({
  text,
  audioUrl,
  onAudioUrl,
}: {
  text: string;
  audioUrl?: string;
  onAudioUrl: (url: string) => void;
}) {
  const [ttsText, setTtsText] = useState(text);
  const [voice, setVoice] = useState("");
  const [loading, setLoading] = useState(false);

  async function generate() {
    if (!ttsText.trim()) {
      toast.error("Vui lòng nhập nội dung đọc.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: ttsText, voice: voice || undefined }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Không tạo được giọng đọc.");
      onAudioUrl(data.audioUrl);
      toast.success("Đã tạo giọng đọc.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tạo được giọng đọc.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-2 sm:max-w-sm">
      <Label htmlFor="tts-text">Tạo giọng đọc VN</Label>
      <div className="flex gap-2">
        <Input
          id="tts-text"
          value={ttsText}
          onChange={(event) => setTtsText(event.target.value)}
          placeholder="Nội dung đọc"
          className="flex-1"
        />
        <Button type="button" onClick={generate} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
          Tạo
        </Button>
      </div>
      <Input
        value={voice}
        onChange={(event) => setVoice(event.target.value)}
        placeholder="Voice ID (tuỳ chọn)"
        className="sm:max-w-[220px]"
      />
      {audioUrl ? (
        <audio controls src={audioUrl} className="h-8 w-full" />
      ) : null}
    </div>
  );
}
