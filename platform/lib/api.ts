import { NextResponse } from "next/server";
import { getUser, getMembership } from "./auth";
import { getAdminClient } from "./supabase/admin";
import { hashApiKey } from "./api-key";
import { rateLimit } from "./rate-limit";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function error(
  message: string,
  status = 400,
  details?: unknown
) {
  return NextResponse.json({ error: message, details }, { status });
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown"
  );
}

export function limit(
  request: Request,
  route: string,
  limit = Number(process.env.RATE_LIMIT_WRITES_PER_MINUTE ?? 30)
): { blocked: boolean; response?: ReturnType<typeof error> } {
  const result = rateLimit(`${route}:${clientIp(request)}`, limit);
  if (result.allowed) return { blocked: false };
  return { blocked: true, response: error("Quá nhiều yêu cầu. Thử lại sau.", 429) };
}

export async function authorizeProject(
  request: Request,
  projectId: string,
  roles?: Array<"owner" | "editor" | "reviewer" | "viewer">
): Promise<
  | { user: Awaited<ReturnType<typeof getUser>>; member: Awaited<ReturnType<typeof getMembership>>; project: Record<string, unknown> }
  | { response: ReturnType<typeof error> }
> {
  const user = await getUser();
  if (!user) return { response: error("Chưa đăng nhập.", 401) };

  const member = await getMembership(projectId, user.id);
  if (!member) return { response: error("Không có quyền với dự án này.", 403) };
  if (roles && !roles.includes(member.role)) {
    return { response: error("Không có quyền với dự án này.", 403) };
  }

  const { data: project, error: projectError } = await getAdminClient()
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();

  if (projectError || !project) {
    return { response: error("Không tìm thấy dự án.", 404) };
  }

  return { user, member, project: project as Record<string, unknown> };
}

export async function verifyProjectKey(
  request: Request,
  projectId: string
): Promise<boolean> {
  const header =
    request.headers.get("x-project-api-key") ??
    (request.headers.get("authorization")?.startsWith("Bearer ")
      ? request.headers.get("authorization")!.slice(7)
      : null);

  if (!header) return false;

  const admin = getAdminClient();
  const { data: key } = await admin
    .from("project_api_keys")
    .select("id")
    .eq("project_id", projectId)
    .eq("key_hash", hashApiKey(header))
    .is("revoked_at", null)
    .maybeSingle();

  if (!key) return false;

  await admin
    .from("project_api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", key.id);

  return true;
}
