import axios from 'axios';

export interface ProgressWebhookPayload {
  jobId: string;
  percent: number;
  stage: 'started' | 'downloading' | 'rendering' | 'completed' | 'failed';
  message?: string;
  metadata?: Record<string, unknown>;
}

export interface ProgressWebhookOptions {
  url: string;
  jobId: string;
  metadata?: Record<string, unknown>;
  minIntervalMs?: number;
  timeoutMs?: number;
}

export class ProgressWebhook {
  private readonly url: string;
  private readonly jobId: string;
  private readonly metadata?: Record<string, unknown>;
  private readonly minIntervalMs: number;
  private readonly timeoutMs: number;
  private lastSentAt = 0;
  private lastPercent = -1;

  constructor(options: ProgressWebhookOptions) {
    this.url = options.url;
    this.jobId = options.jobId;
    this.metadata = options.metadata;
    this.minIntervalMs = options.minIntervalMs ?? 1000;
    this.timeoutMs = options.timeoutMs ?? 5000;
  }

  async send(
    percent: number,
    stage: ProgressWebhookPayload['stage'],
    message?: string
  ): Promise<void> {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    const now = Date.now();
    const isFinal = stage === 'completed' || stage === 'failed' || clamped === 100;
    if (!isFinal && now - this.lastSentAt < this.minIntervalMs) return;
    if (!isFinal && clamped === this.lastPercent) return;
    this.lastSentAt = now;
    this.lastPercent = clamped;
    const payload: ProgressWebhookPayload = {
      jobId: this.jobId,
      percent: clamped,
      stage,
      message,
      metadata: this.metadata,
    };
    try {
      await axios.post(this.url, payload, {
        timeout: this.timeoutMs,
        headers: { 'content-type': 'application/json', 'user-agent': 'n8n-video-maker' },
      });
    } catch {
      // Progress reporting must never fail the render.
    }
  }
}

export function parseFfmpegProgress(seconds: number, totalSeconds: number): number {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return 0;
  const percent = (seconds / totalSeconds) * 100;
  return Math.max(0, Math.min(100, Math.round(percent)));
}
