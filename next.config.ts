import type { NextConfig } from "next";

function parseOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
}

const supabaseOrigin = parseOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const r2PublicOrigin = parseOrigin(process.env.R2_PUBLIC_URL);
const r2AccountOrigin =
  process.env.R2_ACCOUNT_ID && /^[a-f\d]{32}$/i.test(process.env.R2_ACCOUNT_ID)
    ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    : null;

const storageHttpSources = Array.from(
  new Set(
    [
      "https://*.supabase.co",
      "https://*.r2.cloudflarestorage.com",
      "https://*.r2.dev",
      supabaseOrigin,
      r2PublicOrigin,
      r2AccountOrigin,
    ].filter((value): value is string => Boolean(value)),
  ),
);

const storageWsSources = Array.from(
  new Set(
    [
      "wss://*.supabase.co",
      supabaseOrigin ? supabaseOrigin.replace(/^http/, "ws") : null,
    ].filter((value): value is string => Boolean(value)),
  ),
);

const scriptSrc = [
  "'self'",
  "'unsafe-inline'",
  ...(process.env.NODE_ENV === "production" ? [] : ["'unsafe-eval'"]),
].join(" ");

const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  `script-src ${scriptSrc}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${storageHttpSources.join(" ")}`,
  `media-src 'self' blob: ${storageHttpSources.join(" ")}`,
  `connect-src 'self' ${storageHttpSources.join(" ")} ${storageWsSources.join(" ")}`,
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicyReportOnly },
];

const adminNoCacheHeaders = [
  { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, private" },
  { key: "Pragma", value: "no-cache" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/admin",
        headers: adminNoCacheHeaders,
      },
      {
        source: "/admin/:path*",
        headers: adminNoCacheHeaders,
      },
    ];
  },
};

export default nextConfig;
