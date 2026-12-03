import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: { serverActions: { bodySizeLimit: "26mb" } },
  cacheComponents: false,
  partialPrefetching: false,
};

export default nextConfig;
