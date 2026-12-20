import { NextRequest } from "next/server";
import { ttsSchema } from "@/lib/validators";
import { error, json, limit, verifyProjectKey } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { generateTts } from "@/lib/tts";

export async function POST(request: NextRequest) {
  const limited = limit(request, "tts");
  if (limited.blocked) return limited.response!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = ttsSchema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Yêu cầu TTS không hợp lệ.", 422);
  }

  let allowed = false;
  if (parsed.data.projectId) {
    allowed = await verifyProjectKey(request, parsed.data.projectId);
  } else {
    allowed = Boolean(await getUser());
  }
  if (!allowed) return error("Chưa đăng nhập hoặc API key không hợp lệ.", 401);

  const settings = await getAppSettings();
  const provider =
    settings.ttsProvider ?? process.env.TTS_PROVIDER ?? "none";
  const voice =
    parsed.data.voice ?? settings.vbeeVoiceId ?? process.env.VBEE_VOICE_ID;

  try {
    const result = await generateTts(parsed.data.text, voice, {
      provider,
      voice: parsed.data.voice,
    });
    return json({
      audioUrl: result.audioUrl,
      provider: result.provider,
      storagePath: result.storagePath,
    });
  } catch (caught) {
    return error(
      caught instanceof Error ? caught.message : "Không tạo được giọng đọc.",
      502
    );
  }
}
