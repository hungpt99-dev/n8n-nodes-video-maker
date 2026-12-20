import { spawn } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';
import fs from 'fs/promises';

export function resolveFfmpeg(): string {
  const bundled = ffmpegStatic as string | null;
  if (bundled) return bundled;
  return process.env.FFMPEG_PATH || 'ffmpeg';
}

export function ffmpegAvailable(): boolean {
  return Boolean(resolveFfmpeg());
}

/**
 * Extract one cover frame from a video URL (HTTP/HTTPS) using FFmpeg.
 * Writes JPEG to outPath. Returns false when the source cannot be read.
 */
export async function extractFrame(
  videoUrl: string,
  outPath: string,
  options: { atSeconds?: number; maxWidth?: number } = {},
): Promise<boolean> {
  const atSeconds = options.atSeconds ?? 2;
  const maxWidth = options.maxWidth ?? 1280;
  const ffmpeg = resolveFfmpeg();

  return new Promise<boolean>((resolve) => {
    const args = [
      '-y',
      '-ss',
      String(atSeconds),
      '-i',
      videoUrl,
      '-frames:v',
      '1',
      '-vf',
      `scale=${maxWidth}:-2`,
      '-q:v',
      '3',
      outPath,
    ];

    const child = spawn(ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });

    child.on('error', () => resolve(false));
    child.on('close', async (code) => {
      if (code !== 0) {
        await fs.unlink(outPath).catch(() => undefined);
        resolve(false);
        return;
      }
      try {
        const stat = await fs.stat(outPath);
        resolve(stat.size > 0);
      } catch {
        resolve(false);
      }
    });
  });
}
