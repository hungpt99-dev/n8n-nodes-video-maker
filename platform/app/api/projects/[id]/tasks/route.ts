import { NextRequest } from "next/server";
import { z } from "zod";
import { authorizeProject, error, json, verifyProjectKey } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { createTaskRow } from "@/lib/task-service";
import { mergeProjectConfig } from "@/lib/task-config";
import type { Project } from "@/lib/types";

const createTaskSchema = z.object({
  projectId: z.string().uuid(),
  topic: z.string().max(500).optional(),
  products: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        imageUrl: z.string().url().max(2000),
        productLink: z.string().url().max(2000).optional(),
        order: z.number().int().min(0).optional(),
      })
    )
    .min(1)
    .max(100)
    .optional(),
  aspectRatio: z.enum(["9:16", "1:1", "16:9"]).optional(),
  kenBurns: z.boolean().optional(),
  voiceStyle: z.string().max(200).optional(),
  watermark: z.string().max(2000).optional(),
  textOverlay: z.string().max(2000).optional(),
  audioUrl: z.string().url().max(2000).optional(),
  defaultImageDuration: z.number().min(0.1).max(3600).optional(),
  transition: z.enum(["none", "fade", "dissolve"]).optional(),
  transitionDuration: z.number().min(0.1).max(30).optional(),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Yêu cầu không hợp lệ.", 422);
  }

  const admin = getAdminClient();
  let project: Project | null = null;

  if (await verifyProjectKey(request, parsed.data.projectId)) {
    const { data: projectRow } = await admin
      .from("projects")
      .select("*")
      .eq("id", parsed.data.projectId)
      .maybeSingle();
    project = (projectRow as unknown as Project | null) ?? null;
  } else {
    const authorized = await authorizeProject(request, parsed.data.projectId, [
      "owner",
      "editor",
      "reviewer",
    ]);
    if ("response" in authorized) return authorized.response;
    project = authorized.project as unknown as Project;
  }

  if (!project) return error("Không tìm thấy dự án.", 404);
  if (project.status !== "active") {
    return error("Dự án đang tạm dừng hoặc lưu trữ.", 409);
  }

  const config = mergeProjectConfig(project, {
    topic: parsed.data.topic,
    products: parsed.data.products,
    aspectRatio: parsed.data.aspectRatio,
    kenBurns: parsed.data.kenBurns,
    voiceStyle: parsed.data.voiceStyle,
    watermarkUrl: parsed.data.watermark,
    textOverlay: parsed.data.textOverlay,
    audioUrl: parsed.data.audioUrl,
    defaultImageDuration: parsed.data.defaultImageDuration,
    transition: parsed.data.transition,
    transitionDuration: parsed.data.transitionDuration,
  });

  const task = await createTaskRow(admin, project, config, "queued");
  return json({ taskId: task.id, status: task.status }, 201);
}
