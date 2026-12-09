import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

function resolveBackendUrl(): string {
  const raw = process.env.BACKEND_URL || process.env.API_ORIGIN || "http://localhost:3001";
  return raw
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api\/v1$/, "");
}

const nextConfig: NextConfig = {
  productionBrowserSourceMaps: false,
  transpilePackages: ["@shiftly/shared"],
  async headers() {
    return [
      {
        source: "/api/v1/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
          {
            key: "Pragma",
            value: "no-cache",
          },
        ],
      },
    ];
  },
  async rewrites() {
    const backendUrl = resolveBackendUrl();
    return [{ source: "/api/v1/:path*", destination: `${backendUrl}/api/v1/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
