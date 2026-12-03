import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "tesseract.js", "sharp"],
  experimental: { serverActions: { bodySizeLimit: "26mb" } },
  cacheComponents: false,
  partialPrefetching: false,
};

export default nextConfig;
