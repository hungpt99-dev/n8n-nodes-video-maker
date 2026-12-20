import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { appUrl } from "./env";
import { getAdminClient } from "./supabase/admin";
import { logger } from "./logger";

export interface TtsResult {
  audioUrl: string;
  provider: "vbee" | "edge";
  storagePath: string | null;
}

interface AudioPayload {
  buffer?: Buffer;
  url?: string;
}

function extractAudio(payload: unknown): AudioPayload {
  const candidates = [
    (payload as any)?.data?.audio,
    (payload as any)?.data?.url,
    (payload as any)?.audio,
    (payload as any)?.url,
    (payload as any)?.result?.audio,
  ];

  for (const candidate of candidates) {
    if (typeof candidate !== "string" || candidate.length === 0) continue;
    if (candidate.startsWith("data:audio")) {
      const base64 = candidate.split(",", 2)[1] ?? "";
      return { buffer: Buffer.from(base64, "base64") };
    }
    if (/^https?:\/\//i.test(candidate)) return { url: candidate };
    // Some providers return a base64 MP3 without a data URI.
    if (candidate.length > 1000) return { buffer: Buffer.from(candidate, "base64") };
  }

  return {};
}

async function uploadBuffer(
  buffer: Buffer,
  extension: "mp3" | "m4a"
): Promise<{ audioUrl: string; storagePath: string | null }> {
  const bucket = process.env.SUPABASE_TTS_BUCKET ?? "tts";
  const path = `${randomUUID()}.${extension}`;

  try {
    const admin = getAdminClient();
    const { error } = await admin.storage.from(bucket).upload(path, buffer, {
      contentType: `audio/${extension}`,
      upsert: true,
    });
    if (error) throw error;

    const {
      data: { publicUrl },
    } = admin.storage.from(bucket).getPublicUrl(path);
    return { audioUrl: publicUrl, storagePath: path };
  } catch (error) {
    // Fallback for self-hosted/Vercel previews without Supabase Storage.
    logger.warn("TTS storage unavailable, writing to public/tts", {
      message: error instanceof Error ? error.message : String(error),
    });
    const directory = join(process.cwd(), "public", "tts");
    const { mkdir } = await import("node:fs/promises");
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, path), buffer).catch(() => undefined);
    return { audioUrl: `${appUrl()}/tts/${path}`, storagePath: null };
  }
}

async function generateWithVbee(text: string, voice?: string): Promise<AudioPayload> {
  const apiUrl = process.env.VBEE_API_URL;
  const apiKey = process.env.VBEE_API_KEY;
  if (!apiUrl || !apiKey) {
    throw new Error("VBEE_API_URL and VBEE_API_KEY must be set for Vbee TTS.");
  }

  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      text,
      voice_id: voice ?? process.env.VBEE_VOICE_ID ?? "vi-VN-NamMinhNeural",
      audio_format: "MP3",
    }),
    signal: AbortSignal.timeout(30_000),
  });

  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Vbee TTS failed (${response.status}): ${raw.slice(0, 1000)}`);
  }

  let payload: unknown = null;
  try {
    payload = JSON.parse(raw);
  } catch {
    payload = { raw };
  }

  const audio = extractAudio(payload);
  if (!audio.buffer && !audio.url) {
    throw new Error(`Vbee response did not contain an audio URL or MP3: ${raw.slice(0, 1000)}`);
  }
  return audio;
}

async function generateWithEdge(text: string, voice?: string): Promise<AudioPayload> {
  const script = join(
    process.cwd(),
    process.env.EDGE_TTS_SCRIPT ?? "scripts/tts_edge.py"
  );
  const workDir = await mkdtemp(join(tmpdir(), "vmp-edge-"));
  const output = join(workDir, "speech.mp3");

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        "python3",
        [
          script,
          "--text",
          text,
          "--voice",
          voice ?? process.env.EDGE_TTS_VOICE ?? "vi-VN-NamMinhNeural",
          "--out",
          output,
        ],
        { stdio: ["ignore", "pipe", "pipe"] }
      );
      let stderr = "";
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Edge TTS failed (${code}): ${stderr.slice(-1000)}`));
      });
    });

    return { buffer: await readFile(output) };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export async function generateTts(
  text: string,
  voice?: string,
  options?: { provider?: string; voice?: string }
): Promise<TtsResult> {
  const provider = (options?.provider ?? process.env.TTS_PROVIDER ?? "none").toLowerCase();
  if (provider === "none") {
    throw new Error("TTS is disabled. Set TTS_PROVIDER=vbee or TTS_PROVIDER=edge.");
  }

  const audio =
    provider === "edge"
      ? await generateWithEdge(text, options?.voice ?? voice)
      : await generateWithVbee(text, options?.voice ?? voice);

  if (audio.buffer) {
    const isM4a = audio.buffer.subarray(4, 8).toString() === "ftyp";
    const uploaded = await uploadBuffer(audio.buffer, isM4a ? "m4a" : "mp3");
    return {
      audioUrl: uploaded.audioUrl,
      provider: provider as "vbee" | "edge",
      storagePath: uploaded.storagePath,
    };
  }

  if (!audio.url) {
    throw new Error("TTS provider did not return an audio URL or MP3.");
  }

  const normalized = /^https?:\/\//i.test(audio.url)
    ? audio.url
    : `${appUrl()}${audio.url.startsWith("/") ? "" : "/"}${audio.url}`;

  return {
    audioUrl: normalized,
    provider: provider as "vbee" | "edge",
    storagePath: null,
  };
}
