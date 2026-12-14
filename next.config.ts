import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const supabaseOrigin = (() => {
  try {
    const u = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    return u ? new URL(u).origin : "";
  } catch {
    return "";
  }
})();

// Inline scripts are needed for the theme bootstrap and Next's streaming payload; everything else is same-origin.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin}` : ""}${isDev ? " ws: wss:" : ""}`,
  "frame-src 'self' https://www.youtube-nocookie.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=(), payment=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  // SQL migrations are applied at runtime on first DB use (serverless included).
  outputFileTracingIncludes: {
    "/**": ["./drizzle/**", "./node_modules/@tesseract.js-data/**", "./node_modules/tesseract.js/**", "./node_modules/bmp-js/**", "./node_modules/idb-keyval/**", "./node_modules/is-url/**", "./node_modules/node-fetch/**", "./node_modules/whatwg-url/**", "./node_modules/tr46/**", "./node_modules/webidl-conversions/**", "./node_modules/regenerator-runtime/**", "./node_modules/tesseract.js-core/**", "./node_modules/wasm-feature-detect/**", "./node_modules/zlibjs/**"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Native / WASM packages that must run from node_modules instead of being bundled.
  serverExternalPackages: [
    "@electric-sql/pglite",
    "tesseract.js",
    "tesseract.js-core",
    "mammoth",
    "unpdf",
    "postgres",
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
