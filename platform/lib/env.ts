function first(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    if (value && value.trim() !== "") return value.trim();
  }
  return undefined;
}

export function supabaseUrl(): string {
  return first(process.env.SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_URL) ?? "";
}

export function supabaseAnonKey(): string {
  return first(
    process.env.SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) ?? "";
}

export function serviceRoleKey(): string {
  return first(
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.SUPABASE_SERVICE_KEY
  ) ?? "";
}

export function n8nBaseUrl(): string {
  return process.env.N8N_BASE_URL?.replace(/\/$/, "") ?? "";
}

export function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
}

export function hasSupabase(): boolean {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

export function hasServiceRole(): boolean {
  return Boolean(supabaseUrl() && serviceRoleKey());
}

export function hasN8n(): boolean {
  return Boolean(n8nBaseUrl());
}
