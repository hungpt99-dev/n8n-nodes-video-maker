'use client';

import { useState } from 'react';
import type { TtsResult } from '@/lib/types';
import { Alert, Button, Input, Select, Spinner } from './ui';

export default function TtsPanel({
  text,
  usedUrl,
  onUseAudio,
  onClear,
}: {
  text: string;
  usedUrl?: string;
  onUseAudio: (url: string) => void;
  onClear: () => void;
}) {
  const [provider, setProvider] = useState('');
  const [voice, setVoice] = useState('vi-VN-NamMinhNeural');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TtsResult | null>(null);

  async function generate() {
    if (!text.trim()) {
      setError('Hãy nhập chủ đề/script trước khi tạo giọng đọc.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          provider: provider || undefined,
          voice: voice || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || `Tạo giọng đọc thất bại (${res.status}).`);
      setResult(data);
      onUseAudio(data.audioUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được giọng đọc.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
        <div>
          <label htmlFor="tts-provider" className="mb-1 block text-xs font-medium text-slate-600">
            Nhãn hiệu TTS
          </label>
          <Select
            id="tts-provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          >
            <option value="">Mặc định của server</option>
            <option value="vbee">Vbee</option>
            <option value="edge">Edge TTS</option>
          </Select>
        </div>
        <div>
          <label htmlFor="tts-voice" className="mb-1 block text-xs font-medium text-slate-600">
            Giọng / voice ID
          </label>
          <Input
            id="tts-voice"
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
            placeholder="vi-VN-NamMinhNeural"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={generate} disabled={busy || !text.trim()} size="sm">
          {busy ? (
            <>
              <Spinner /> Đang đọc…
            </>
          ) : (
            'Tạo file MP3'
          )}
        </Button>
        {result ? (
          <span className="text-xs text-emerald-700">
            Đã tạo bằng {result.provider} · {(result.bytes / 1024).toFixed(1)} KB
          </span>
        ) : null}
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {result ? (
        <div className="space-y-2 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
          <audio controls preload="none" src={result.audioUrl} className="w-full" />
          <div className="flex flex-wrap items-center gap-2">
            {usedUrl === result.audioUrl ? (
              <span className="text-xs font-medium text-emerald-700">
                Đã dùng cho video này
              </span>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onUseAudio(result.audioUrl)}
              >
                Dùng audio này
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onClear}>
              Bỏ audio
            </Button>
          </div>
        </div>
      ) : null}

      <p className="text-xs text-slate-500">
        Nội dung đọc lấy từ ô script/chủ đề ở trên. Nếu TTS chưa được cấu hình, xem README
        (VBEER_API_URL hoặc pip install edge-tts).
      </p>
    </div>
  );
}
