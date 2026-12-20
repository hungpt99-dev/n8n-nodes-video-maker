import { NextRequest } from "next/server";
import { createApiKeySchema } from "@/lib/validators";
import { authorizeProject, error, json, limit } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";
import { generateApiKey, hashApiKey, keyPrefix } from "@/lib/api-key";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await authorizeProject(_request, params.id, ["owner"]);
  if ("response" in result) return result.response;

  const { data, error: fetchError } = await getAdminClient()
    .from("project_api_keys")
    .select("id,name,key_prefix,created_at,last_used_at,revoked_at")
    .eq("project_id", params.id)
    .order("created_at", { ascending: false });

  if (fetchError) return error("Không tải được API keys.", 500);
  return json(data ?? []);
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const limited = limit(request, "project:keys:create");
  if (limited.blocked) return limited.response!;

  const result = await authorizeProject(request, params.id, ["owner"]);
  if ("response" in result) return result.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Body phải là JSON hợp lệ.", 400);
  }

  const parsed = createApiKeySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message ?? "Tên API key không hợp lệ.", 422);
  }

  const key = generateApiKey();
  const { data, error: insertError } = await getAdminClient()
    .from("project_api_keys")
    .insert({
      project_id: params.id,
      name: parsed.data.name,
      key_hash: hashApiKey(key),
      key_prefix: keyPrefix(key),
      created_by: result.user?.id ?? null,
    })
    .select("id,name,key_prefix,created_at,last_used_at,revoked_at")
    .single();

  if (insertError || !data) {
    return error(`Không tạo được API key: ${insertError?.message ?? "unknown"}`, 500);
  }

  return json({ ...data, key }, 201);
}
