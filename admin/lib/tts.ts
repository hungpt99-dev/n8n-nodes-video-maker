import { execFile } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';

export interface TtsResult {
  audioUrl: string;
  provider: string;
  filename: string;
  bytes: number;
}

function firstString(value: any, keys: string[]): string | undefined {
  for (const key of keys) {
    const v = value?.[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return undefined;
}

function base64ToBuffer(value: string): Buffer {
  const clean = value.replace(/^data:audio\/[^;]+;base64,/, '');
  return Buffer.from(clean, 'base64');
}

async function saveAudio(buffer: Buffer, provider: string): Promise<TtsResult> {
  const dir = process.env.TTS_PUBLIC_DIR || 'public/tts';
  const filename = `${Date.now()}-${randomUUID()}.mp3`;

  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, filename), buffer);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Không ghi được file audio vào "${dir}" (${reason}). Trên Vercel, hãy dùng provider trả URL trực tiếp (Vbee) hoặc lưu vào S3/R2 rồi trả URL đó.`,
    );
  }

  const base = (
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : '')
  ).replace(/\/+$/, '');

  if (!base) {
    throw new Error(
      'Chưa set NEXT_PUBLIC_APP_URL. Cần URL công khai để n8n tải file MP3 về (hoặc dùng Vbee trả URL trực tiếp).',
    );
  }

  return {
    audioUrl: `${base}/tts/${filename}`,
    provider,
    filename,
    bytes: buffer.length,
  };
}

async function withVbee(text: string, voice?: string): Promise<TtsResult> {
  const endpoint = process.env.VBEER_API_URL;
  if (!endpoint) {
    throw new Error(
      'Chưa cấu hình VBEER_API_URL. Copy .env.local.example, điền endpoint/key Vbee rồi khởi động lại.',
    );
  }

  const body = {
    text,
    voice_id: voice || process.env.VBEER_VOICE_ID || 'vi-VN-NamMinhNeural',
    speed: Number(process.env.VBEER_SPEED || 1),
    audio_format: 'mp3',
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.VBEER_API_KEY || ''}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });

  const resText = await res.text();
  if (!res.ok) {
    throw new Error(`Vbee trả về HTTP ${res.status}: ${resText.slice(0, 400)}`);
  }

  let json: any = null;
  try {
    json = JSON.parse(resText);
  } catch {
    json = null;
  }

  if (json) {
    const directUrl =
      firstString(json, ['audioUrl', 'audio_url', 'downloadUrl', 'download_url', 'url']) ||
      firstString(json?.data, ['audioUrl', 'url', 'downloadUrl']);
    if (directUrl && /^https?:\/\//i.test(directUrl)) {
      return { audioUrl: directUrl, provider: 'vbee', filename: 'tts.mp3', bytes: 0 };
    }

    const b64 =
      firstString(json, ['audioData', 'audio_data', 'base64', 'data']) ||
      firstString(json?.data, ['audioData', 'base64', 'data']);
    if (b64) {
      return saveAudio(base64ToBuffer(b64), 'vbee');
    }
  } else if (/^data:audio\/|^https?:\/\//i.test(resText.trim())) {
    const value = resText.trim();
    if (/^data:audio\//i.test(value)) {
      return saveAudio(base64ToBuffer(value), 'vbee');
    }
    return { audioUrl: value, provider: 'vbee', filename: 'tts.mp3', bytes: 0 };
  }

  throw new Error(
    'Không đọc được audio từ phản hồi Vbee. Nếu API trả field khác, cấu hình lại endpoint/field theo tài liệu Vbee.',
  );
}

async function withEdge(text: string, voice?: string): Promise<TtsResult> {
  const script = process.env.EDGE_TTS_SCRIPT || 'scripts/tts_edge.py';
  const out = path.join(os.tmpdir(), `edge-tts-${randomUUID()}.mp3`);
  const py = process.env.PYTHON_BIN || 'python3';

  try {
    await execFileAsync(
      py,
      [
        script,
        '--text',
        text,
        '--voice',
        voice || process.env.EDGE_TTS_VOICE || 'vi-VN-NamMinhNeural',
        '--out',
        out,
      ],
      { timeout: 120_000, maxBuffer: 1024 * 1024 },
    );

    const buffer = await fs.readFile(out);
    if (!buffer.length) throw new Error('Edge TTS đã tạo file rỗng');
    return saveAudio(buffer, 'edge');
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Edge TTS thất bại. Cần pip install edge-tts và script ${script} khả dụng. Chi tiết: ${reason.slice(0, 400)}`,
    );
  } finally {
    await fs.unlink(out).catch(() => undefined);
  }
}

function execFileAsync(
  file: string,
  args: string[],
  options: { timeout: number; maxBuffer: number },
): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(file, args, options, (error, _stdout, stderr) => {
      if (error) {
        reject(new Error(stderr || error.message));
        return;
      }
      resolve();
    });
  });
}

export async function generateVietnameseTts(
  text: string,
  options: { provider?: string; voice?: string } = {},
): Promise<TtsResult> {
  const clean = text.trim();
  if (!clean) throw new Error('Vui lòng nhập nội dung cần đọc thành giọng nói.');
  if (clean.length > 5000) throw new Error('Nội dung quá dài (tối đa 5000 ký tự).');

  const provider = (options.provider || process.env.TTS_PROVIDER || 'none').toLowerCase();
  if (['none', 'off', 'disabled'].includes(provider)) {
    throw new Error(
      'TTS đang tắt. Đặt TTS_PROVIDER=vbee hoặc TTS_PROVIDER=edge trong .env.local.',
    );
  }
  if (provider === 'vbee') return withVbee(clean, options.voice);
  if (provider === 'edge') return withEdge(clean, options.voice);

  throw new Error(`Định dạng TTS_PROVIDER không hỗ trợ: ${provider}`);
}
