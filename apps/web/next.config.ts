import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";
const turnstile = "https://challenges.cloudflare.com";

// Security review M1. Pages may load scripts only from this site and Cloudflare Turnstile,
// images only from the game-art hosts, and no other site may show them in a frame. The browser
// never talks to Supabase directly (every call goes through the server), so connect-src stays
// on this site. 'unsafe-inline' scripts are needed for Next's inline bootstrap without per-request
// nonces, which would turn off the static page shells; 'unsafe-eval' is only for dev reloads.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${turnstile}${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://assets.clashk.ing https://media.ffycdn.net https://api-assets.clashofclans.com",
  "font-src 'self' data:",
  `connect-src 'self' ${turnstile}${dev ? " ws: wss:" : ""}`,
  `frame-src ${turnstile}`,
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Browsers ignore this over plain http, so it only takes effect on the deployed https site.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  transpilePackages: ["@builderqueue/core", "@builderqueue/coc", "@builderqueue/db", "@builderqueue/telegram"],
  experimental: {
    // Exports are capped at 1 MB in core; leave headroom for form encoding.
    serverActions: { bodySizeLimit: "2mb" },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
