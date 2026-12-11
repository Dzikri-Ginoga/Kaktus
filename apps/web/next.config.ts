import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["googleapis"],
  images: {
    formats: ["image/avif", "image/webp"],
  },
};

export default nextConfig;
