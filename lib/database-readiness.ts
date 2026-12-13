import { supabaseAdminHeaders, supabaseElevatedKeyFromEnv } from "./supabase-admin.ts";

export async function checkDatabaseReadiness(
  fetcher: typeof fetch = fetch,
  config = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: supabaseElevatedKeyFromEnv() },
) {
  if (!config.url || !config.key) return false;
  try {
    const url = new URL("/rest/v1/simulations", config.url);
    if (url.protocol !== "https:") return false;
    url.searchParams.set("select", "id");
    url.searchParams.set("limit", "1");
    const response = await fetcher(url, {
      method: "HEAD", headers: supabaseAdminHeaders(config.key),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500)
    });
    return response.ok;
  } catch { return false; }
}
