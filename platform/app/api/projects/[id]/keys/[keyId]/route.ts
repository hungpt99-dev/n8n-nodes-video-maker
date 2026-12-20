import { NextRequest } from "next/server";
import { authorizeProject, error, json } from "@/lib/api";
import { getAdminClient } from "@/lib/supabase/admin";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string; keyId: string } }
) {
  const result = await authorizeProject(_request, params.id, ["owner"]);
  if ("response" in result) return result.response;

  const { error: updateError } = await getAdminClient()
    .from("project_api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", params.keyId)
    .eq("project_id", params.id);

  if (updateError) return error(`Không thu hồi được API key: ${updateError.message}`, 500);

  return json({ ok: true });
}
