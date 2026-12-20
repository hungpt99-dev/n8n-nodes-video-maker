import { redirect } from "next/navigation";
import type { MemberRole, Project, Profile } from "./types";
import { getAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";

export interface AuthUser {
  id: string;
  email?: string | null;
  [key: string]: unknown;
}

export interface Membership {
  project_id: string;
  user_id: string;
  role: MemberRole;
  created_at: string;
  is_admin?: boolean;
}

export async function getUser(): Promise<AuthUser | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user as AuthUser | null;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await getAdminClient()
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("profiles fetch failed", error.message);
    return null;
  }
  return (data as Profile | null) ?? null;
}

export async function getCurrentProfile(): Promise<Profile | null> {
  const user = await getUser();
  if (!user) return null;
  return getProfile(user.id);
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<{
  user: AuthUser;
  profile: Profile;
}> {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile || profile.role !== "admin") {
    redirect("/projects?error=forbidden");
  }
  return { user, profile };
}

export async function getMembership(
  projectId: string,
  userId: string
): Promise<Membership | null> {
  const admin = getAdminClient();
  const { data: member } = await admin
    .from("project_members")
    .select("project_id,user_id,role,created_at")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  if (member) return member as Membership;

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (profile?.role === "admin") {
    return {
      project_id: projectId,
      user_id: userId,
      role: "owner",
      created_at: new Date().toISOString(),
      is_admin: true,
    };
  }

  return null;
}

export async function requireProjectMember(
  projectId: string,
  options: { roles?: MemberRole[]; user?: AuthUser | null } = {}
): Promise<{
  user: AuthUser;
  profile: Profile | null;
  member: Membership;
  project: Project;
}> {
  const user = options.user ?? (await getUser());
  if (!user) redirect("/login");

  const member = await getMembership(projectId, user.id);
  if (!member) redirect("/projects?error=forbidden");
  if (options.roles && !options.roles.includes(member.role)) {
    redirect("/projects?error=forbidden");
  }

  const { data: project, error } = await getAdminClient()
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();

  if (error || !project) {
    // A missing project is not a permission problem; send the owner back to the list.
    redirect("/projects?error=not-found");
  }

  const profile = await getProfile(user.id);
  return { user, profile, member, project: project as Project };
}
