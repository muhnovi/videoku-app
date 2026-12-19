import type { CookieOptions } from "@supabase/ssr";

/**
 * Shared cookie options for Supabase SSR.
 *
 * NOTE: `httpOnly` must remain `false` while the app uses `createBrowserClient`
 * for admin login, client-side uploads, and direct Supabase CRUD, because the
 * browser SDK reads/refreshes auth cookies via `document.cookie`.
 * Moving to `httpOnly: true` requires migrating all auth and data mutations to
 * server-only Route Handlers / Server Actions (BFF pattern).
 */
export function getSupabaseCookieOptions(isSecure: boolean): CookieOptions {
  return {
    path: "/",
    sameSite: "lax",
    secure: isSecure,
    httpOnly: false,
  };
}
