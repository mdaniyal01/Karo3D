import type { NextConfig } from "next";

/**
 * In production the website talks to the backend through /api on its own domain, so login cookies are
 * first-party and no custom domain is needed. Set BACKEND_URL to the backend deployment, no trailing slash.
 */
const backend = process.env.BACKEND_URL?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return backend ? [{ source: "/api/:path*", destination: `${backend}/:path*` }] : [];
  },
  // Left off on purpose: with cacheComponents (partial prerendering) on, production pages showed intermittent
  // React hydration errors (about 1 in 5 loads). With it off: 0 errors in 48 loads. Nothing here needs it.
  cacheComponents: false,
  partialPrefetching: false,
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
