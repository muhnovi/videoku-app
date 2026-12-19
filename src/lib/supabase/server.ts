import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { getSupabaseCookieOptions } from "./cookie-options";

export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase server configuration is incomplete.");

  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const forwardedProto = headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const isSecure = forwardedProto === "https";
  const cookieOptions = getSupabaseCookieOptions(isSecure);

  return createServerClient(url, key, {
    cookieOptions,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, { ...options, ...cookieOptions }),
          );
        } catch {
          // Ignore cookie writes when invoked from a read-only Server Component render.
        }
      },
    },
  });
}
