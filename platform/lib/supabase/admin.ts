import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serviceRoleKey, supabaseUrl } from "../env";

export type AdminClient = SupabaseClient<any, any, any>;
type CreatedClient = ReturnType<typeof createClient>;

let admin: AdminClient | null = null;

export function getAdminClient(): AdminClient {
  if (admin) return admin;

  const url = supabaseUrl();
  const key = serviceRoleKey();
  if (!url || !key) {
    throw new Error(
      "Supabase service role is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SERVICE_KEY)."
    );
  }

  admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
