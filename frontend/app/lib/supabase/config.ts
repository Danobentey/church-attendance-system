export type PublicSupabaseConfig = { url: string; anonKey: string };
declare global { interface Window { __CHURCH_PUBLIC_CONFIG__?: PublicSupabaseConfig } }

/** Public local credentials are supplied by the launcher at request time. */
export function getPublicSupabaseConfig(): PublicSupabaseConfig {
  if (typeof window !== "undefined") return window.__CHURCH_PUBLIC_CONFIG__ ?? {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  };
  return {
    url: process.env.DESKTOP_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    anonKey: process.env.DESKTOP_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  };
}
export function publicConfigScript(config: PublicSupabaseConfig): string {
  return `window.__CHURCH_PUBLIC_CONFIG__=${JSON.stringify({ url: config.url, anonKey: config.anonKey }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")};`;
}
