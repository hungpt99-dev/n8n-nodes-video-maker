import { createBrowserClient } from "@supabase/ssr";
import { supabaseAnonKey, supabaseUrl } from "../env";

let browser: ReturnType<typeof createBrowserClient> | null = null;

export function getBrowserClient() {
  if (browser) return browser;

  const url = supabaseUrl();
  const anonKey = supabaseAnonKey();
  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY."
    );
  }

  browser = createBrowserClient(url, anonKey);
  return browser;
}
