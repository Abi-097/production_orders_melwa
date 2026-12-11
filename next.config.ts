import type { NextConfig } from "next";

// All pages are per-user and authenticated, so we use classic dynamic rendering
// (cacheComponents off) rather than static shells.
const nextConfig: NextConfig = {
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
