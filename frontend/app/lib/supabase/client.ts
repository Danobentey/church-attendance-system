import { getPublicSupabaseConfig } from "./config";
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const { url, anonKey } = getPublicSupabaseConfig();
  return createBrowserClient(
    url,
    anonKey
  );
}
