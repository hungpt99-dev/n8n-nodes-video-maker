export function createThumbnailCommand(
  inputPath: string,
  outputPath: string,
  timeSeconds: number,
  ffmpegBinary = 'ffmpeg'
): string {
  const time = Math.max(0, timeSeconds);
  return (
    `"${ffmpegBinary}" -ss ${time.toFixed(2)} -i "${inputPath}" ` +
    `-frames:v 1 -q:v 2 -y "${outputPath}"`
  );
}

export function parseFfmpegTime(line: string): number | null {
  const match = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(line);
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

export function applyJobOverrides<T extends Record<string, unknown>>(
  base: T,
  job: Record<string, unknown>
): T {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(job)) {
    if (value === undefined || value === null) continue;
    merged[key] = value;
  }
  return merged as T;
}
