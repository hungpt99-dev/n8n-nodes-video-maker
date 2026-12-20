import { z } from "zod";
import { validateCron } from "./schedule";

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

const aspectRatio = z.enum(["9:16", "1:1", "16:9"]);
const productSchema = z.object({
  name: z.string().min(1).max(200),
  imageUrl: z.string().url().max(2000),
  productLink: z.string().url().max(2000).optional(),
  order: z.number().int().min(0).optional(),
});

const contentConfigSchema = z
  .object({
    topic: z.string().max(500).optional(),
    products: z.array(productSchema).min(1).max(100),
    aspectRatio,
    kenBurns: z.boolean(),
    voiceStyle: z.string().max(200).optional(),
    scriptPrompt: z.string().max(5000).optional(),
    watermarkEnabled: z.boolean().optional(),
    watermarkUrl: z.string().url().max(2000).optional(),
    textOverlayEnabled: z.boolean().optional(),
    textOverlay: z.string().max(2000).optional(),
    audioUrl: z.string().url().max(2000).optional(),
    topN: z.number().int().min(1).max(100).optional(),
    includeOrderInOverlay: z.boolean().optional(),
    defaultImageDuration: z.number().min(0.1).max(3600).optional(),
    transition: z.enum(["none", "fade", "dissolve"]).optional(),
    transitionDuration: z.number().min(0.1).max(30).optional(),
  })
  .partial();

const projectBaseInput = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional().nullable(),
  n8n_workflow_id: z.string().min(1).max(200).optional().nullable(),
  n8n_workflow_url: z.string().url().max(1000).optional().nullable(),
  schedule_cron: z.string().min(3).max(200),
  timezone: z.string().min(1).max(100),
  content_config: contentConfigSchema,
  publish_targets: z.array(z.object({ type: z.enum(["tiktok", "youtube"]), accountId: z.string().max(200).optional(), enabled: z.boolean().optional() })).max(20),
  approval_policy: z.enum(["auto", "manual"]),
  status: z.enum(["active", "paused", "archived"]).default("active"),
});

const projectBaseSchema = projectBaseInput.superRefine((value, ctx) => {
  if (!validateCron(value.schedule_cron, value.timezone)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Cron expression hoặc timezone không hợp lệ.", path: ["schedule_cron"] });
  }
  if (!isValidTimezone(value.timezone)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Timezone không hợp lệ.", path: ["timezone"] });
  }
});

export const projectSchema = projectBaseSchema;

export const projectUpdateSchema = projectBaseInput
  .partial()
  .extend({
    name: z.string().min(1).max(120).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.schedule_cron) {
      if (!validateCron(value.schedule_cron, value.timezone ?? "UTC")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Cron expression hoặc timezone không hợp lệ.",
          path: ["schedule_cron"],
        });
      }
    }
    if (value.timezone && !isValidTimezone(value.timezone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Timezone không hợp lệ.",
        path: ["timezone"],
      });
    }
  });

export const generateTaskSchema = z.object({
  projectId: z.string().uuid(),
  topic: z.string().max(500).optional(),
  products: z.array(productSchema).min(1).max(100).optional(),
  aspectRatio: aspectRatio.optional(),
  kenBurns: z.boolean().optional(),
  voiceStyle: z.string().max(200).optional(),
  watermark: z.string().max(2000).optional(),
  textOverlay: z.string().max(2000).optional(),
  topN: z.number().int().min(1).max(100).optional(),
});

export const batchTaskSchema = z.object({
  projectId: z.string().uuid(),
  items: z.array(z.object({
    topic: z.string().max(500).optional(),
    products: z.array(productSchema).min(1).max(100),
    aspectRatio: aspectRatio.optional(),
    kenBurns: z.boolean().optional(),
    voiceStyle: z.string().max(200).optional(),
  })).min(1).max(100),
});

export const approvalSchema = z.object({
  decision: z.enum(["approve", "reject", "edit"]),
  notes: z.string().max(5000).optional(),
  editedConfig: contentConfigSchema.optional(),
});

export const webhookTaskUpdateSchema = z.object({
  taskId: z.string().min(1).max(200),
  status: z.enum(["queued", "rendering", "awaiting_review", "approved", "rejected", "published", "failed", "ready"]).optional(),
  videoUrl: z.string().url().max(2000).optional(),
  thumbnailUrl: z.string().url().max(2000).optional(),
  error: z.string().max(5000).optional(),
  projectId: z.string().uuid().optional(),
});

export const webhookReadySchema = z.object({
  taskId: z.string().min(1).max(200),
  projectId: z.string().uuid().optional(),
});

export const publishSchema = z.object({
  taskId: z.string().min(1).max(200),
  targets: z.array(z.enum(["tiktok", "youtube"])).min(1).max(10),
});

export const ttsSchema = z.object({
  text: z.string().min(1).max(5000),
  voice: z.string().max(200).optional(),
  projectId: z.string().uuid().optional(),
});

export const createApiKeySchema = z.object({
  name: z.string().min(1).max(100).default("n8n"),
});

export const settingsSchema = z.object({
  n8nBaseUrl: z.string().url().max(500).optional(),
  ttsProvider: z.enum(["vbee", "edge", "none"]).optional(),
  vbeeApiUrl: z.string().url().max(500).optional(),
  vbeeVoiceId: z.string().max(200).optional(),
  defaultTimezone: z.string().min(1).max(100).optional(),
  notificationEmail: z.string().email().max(200).optional(),
  telegramBotToken: z.string().max(200).optional(),
  tiktokAccessToken: z.string().max(4000).optional(),
  youtubeAccessToken: z.string().max(4000).optional(),
});
