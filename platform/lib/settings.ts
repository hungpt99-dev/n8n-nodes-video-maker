import { getAdminClient, type AdminClient } from "./supabase/admin";

export interface AppSettings {
  n8nBaseUrl?: string;
  ttsProvider?: string;
  vbeeApiUrl?: string;
  vbeeVoiceId?: string;
  defaultTimezone?: string;
  notificationEmail?: string;
  tiktokAccessToken?: string;
  youtubeAccessToken?: string;
}

export async function getSettings(
  admin?: AdminClient
): Promise<Record<string, unknown>> {
  try {
    const client = admin ?? getAdminClient();
    const { data, error } = await client.from("settings").select("key,value");
    if (error) return {};
    return Object.fromEntries(
      (data ?? []).map((row: { key: string; value: unknown }) => [row.key, row.value])
    );
  } catch {
    return {};
  }
}

export async function getAppSettings(admin?: AdminClient): Promise<AppSettings> {
  const settings = await getSettings(admin);
  return {
    n8nBaseUrl: typeof settings.n8nBaseUrl === "string" ? settings.n8nBaseUrl : undefined,
    ttsProvider: typeof settings.ttsProvider === "string" ? settings.ttsProvider : undefined,
    vbeeApiUrl: typeof settings.vbeeApiUrl === "string" ? settings.vbeeApiUrl : undefined,
    vbeeVoiceId: typeof settings.vbeeVoiceId === "string" ? settings.vbeeVoiceId : undefined,
    defaultTimezone:
      typeof settings.defaultTimezone === "string" ? settings.defaultTimezone : undefined,
    notificationEmail:
      typeof settings.notificationEmail === "string" ? settings.notificationEmail : undefined,
    tiktokAccessToken:
      typeof settings.tiktokAccessToken === "string" ? settings.tiktokAccessToken : undefined,
    youtubeAccessToken:
      typeof settings.youtubeAccessToken === "string" ? settings.youtubeAccessToken : undefined,
  };
}

export async function getN8nBaseUrl(): Promise<string> {
  const settings = await getAppSettings();
  if (settings.n8nBaseUrl?.trim()) return settings.n8nBaseUrl.replace(/\/$/, "");
  const { n8nBaseUrl } = await import("./env");
  return n8nBaseUrl();
}

export async function saveSettings(
  admin: AdminClient,
  entries: Record<string, unknown>
): Promise<void> {
  const rows = Object.entries(entries).map(([key, value]) => ({
    key,
    value,
    updated_at: new Date().toISOString(),
  }));
  const { error } = await admin.from("settings").upsert(rows, { onConflict: "key" });
  if (error) throw new Error(`Không lưu settings: ${error.message}`);
}
