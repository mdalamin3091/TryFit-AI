import type { NextConfig } from "next";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "http", hostname: "localhost", port: "5000" },
      { protocol: "https", hostname: "**" },
    ],
  },
  // Proxy /api/* to the Express backend so the browser sees same-origin
  // requests — cookies are sent without CORS credentials juggling.
  // lib/api.ts depends on this rewrite existing.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_URL}/api/:path*` },
      // Product, preset, and result images all live on the backend disk and are
      // referenced as `/uploads/...` paths. Without this they all 404.
      { source: "/uploads/:path*", destination: `${API_URL}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
