import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@builderqueue/core", "@builderqueue/db"],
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
