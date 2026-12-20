import { n8nBaseUrl } from "./env";
import { logger } from "./logger";
import { getN8nBaseUrl } from "./settings";

export const N8N_WEBHOOK_PATHS = {
  create: "/webhook/video-create",
  status: "/webhook/video-status",
  publish: "/webhook/publish",
} as const;

const TIMEOUT_MS = 20_000;

export async function callN8n<T = unknown>(path: string, body: unknown): Promise<T> {
  const base = await getN8nBaseUrl();
  if (!base) throw new Error("N8N_BASE_URL is not configured.");

  const url = new URL(path, base.endsWith("/") ? base : `${base}/`);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
  };
  if (process.env.N8N_WEBHOOK_SECRET) {
    headers["x-webhook-secret"] = process.env.N8N_WEBHOOK_SECRET;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await response.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
    }

    if (!response.ok) {
      logger.error("n8n request failed", {
        path,
        status: response.status,
        body: text.slice(0, 1000),
      });
      throw new Error(
        `n8n ${path} failed with ${response.status}: ${text.slice(0, 500)}`
      );
    }

    return data as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`n8n ${path} timed out after ${TIMEOUT_MS}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function callN8nStatus(taskId: string) {
  const base = await getN8nBaseUrl();
  if (!base) throw new Error("N8N_BASE_URL is not configured.");
  const url = new URL(
    `/webhook/video-status?taskId=${encodeURIComponent(taskId)}`,
    base.endsWith("/") ? base : `${base}/`
  );
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`n8n status request failed with ${response.status}`);
  }
  return (await response.json()) as {
    taskId: string;
    status: string;
    videoUrl?: string;
    thumbnailUrl?: string;
    error?: string;
  };
}
