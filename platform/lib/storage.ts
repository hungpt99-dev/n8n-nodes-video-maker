import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegStatic from "ffmpeg-static";
import type { AdminClient } from "./supabase/admin";

function runFfmpeg(args: string[]): Promise<void> {
  const binary = ffmpegStatic || process.env.FFMPEG_PATH || "ffmpeg";

  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg failed (${code}): ${stderr.slice(-1000)}`));
    });
  });
}

export async function uploadFile(
  admin: AdminClient,
  bucket: string,
  path: string,
  body: Buffer | Uint8Array,
  contentType: string
): Promise<string> {
  const { error } = await admin.storage.from(bucket).upload(path, body, {
    contentType,
    upsert: true,
  });

  if (error) throw new Error(`Storage upload failed: ${error.message}`);

  const {
    data: { publicUrl },
  } = admin.storage.from(bucket).getPublicUrl(path);
  return publicUrl;
}

/**
 * Extract a cover frame from a video URL and store it in the thumbnails bucket.
 * Returns the public URL. The caller should pass a task id for a stable path prefix.
 */
export async function makeThumbnail(
  admin: AdminClient,
  videoUrl: string,
  taskId: string
): Promise<string> {
  const bucket = process.env.SUPABASE_THUMBNAIL_BUCKET ?? "thumbnails";
  const workDir = await mkdtemp(join(tmpdir(), "vmp-thumb-"));

  try {
    const response = await fetch(videoUrl, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) {
      throw new Error(`Unable to download video (${response.status})`);
    }
    const video = Buffer.from(await response.arrayBuffer());
    const input = join(workDir, "input.mp4");
    const output = join(workDir, "cover.jpg");
    await writeFile(input, video);

    await runFfmpeg([
      "-y",
      "-ss",
      "1",
      "-i",
      input,
      "-frames:v",
      "1",
      "-vf",
      "scale=1280:-2",
      "-q:v",
      "3",
      output,
    ]);

    const cover = await readFile(output);
    return await uploadFile(
      admin,
      bucket,
      `${taskId}-${Date.now()}.jpg`,
      cover,
      "image/jpeg"
    );
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
