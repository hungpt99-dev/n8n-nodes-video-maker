import { NextRequest } from "next/server";
import { z } from "zod";
import { settingsSchema } from "@/lib/validators";
import { getUser } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import { getSettings, saveSettings } from "@/lib/settings";
import { error, json } from "@/lib/api";

const SECRET_SETTINGS = new Set([
  "telegramBotToken",
  "tiktokAccessToken",
  "youtubeAccessToken",
]);

function maskSettings(settings: Record<string, unknown>) {
  const masked = { ...settings };
  for (const key of SECRET_SETTINGS) {
    if (masked[key]) masked[key] = "***";
  }
  return masked;
}

export async function GET() {
  const user = await getUser();
  if (!user) return error("Chưa đăng nhập.", 401);

  const admin = getAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id,email,role,notifications")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "admin") return error("Chỉ admin có thể xem cài đặt.", 403);

  return json({
    settings: maskSettings((await getSettings(admin)) as Record<string, unknown>),
    profile: {
      id: profile.id,
      email: profile.email,
      role: profile.role,
      notifications: profile.notifications,
    },
  });
}

export async function PATCH(request: NextRequest) {
  const user = await getUser();
  if (!user) return error("Chưa đăng nhập.", 401);

  const admin = getAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id,email,role,notifications")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "admin") return error("Chỉ admin có thể thay đổi cài đặt.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const settingsPatchSchema = settingsSchema.extend({
    notifyOnReview: z.boolean().optional(),
    notifyOnPublish: z.boolean().optional(),
  });
  const parsed = settingsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Cài đặt không hợp lệ.", 422);
  }

  const entries: Record<string, unknown> = {};
  const keys = [
    "n8nBaseUrl",
    "ttsProvider",
    "vbeeApiUrl",
    "vbeeVoiceId",
    "defaultTimezone",
    "notificationEmail",
    "telegramBotToken",
    "tiktokAccessToken",
    "youtubeAccessToken",
  ] as const;

  for (const key of keys) {
    const value = parsed.data[key];
    if (value !== undefined) entries[key] = value;
  }

  if (Object.keys(entries).length > 0) {
    try {
      await saveSettings(admin, entries);
    } catch (saveError) {
      return error(
        saveError instanceof Error ? saveError.message : "Không lưu cài đặt.",
        500
      );
    }
  }

  const profileUpdates: Record<string, unknown> = {};
  const existingNotifications = (profile.notifications ?? {}) as Record<string, unknown>;
  profileUpdates.notifications = {
    ...existingNotifications,
    emailAddress: parsed.data.notificationEmail ?? existingNotifications.emailAddress,
    notifyOnReview: parsed.data.notifyOnReview ?? existingNotifications.notifyOnReview ?? true,
    notifyOnPublish:
      parsed.data.notifyOnPublish ?? existingNotifications.notifyOnPublish ?? true,
  };
  if (Object.keys(profileUpdates).length > 0) {
    await admin.from("profiles").update(profileUpdates).eq("id", user.id);
  }

  return json({
    ok: true,
    settings: maskSettings((await getSettings(admin)) as Record<string, unknown>),
    profile: {
      id: profile.id,
      email: profile.email,
      role: profile.role,
      notifications: profileUpdates.notifications ?? profile.notifications,
    },
  });
}
