import type { NextConfig } from "next";

function validateUrl(name: string, value: string): void {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      throw new Error();
    }
  } catch {
    throw new Error(`${name} must be an HTTP(S) URL without credentials`);
  }
}

validateUrl("BACKEND_URL", process.env.BACKEND_URL ?? "http://localhost:8000");
validateUrl("NEXT_PUBLIC_SITE_URL", process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
if (cloudName && !/^[a-zA-Z0-9_-]+$/.test(cloudName)) {
  throw new Error("CLOUDINARY_CLOUD_NAME is invalid");
}

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    NEXT_PUBLIC_MEDIA_CLOUD_NAME: cloudName ?? "",
  },
  images: {
    remotePatterns: cloudName ? [{
      protocol: "https",
      hostname: "res.cloudinary.com",
      pathname: `/${cloudName}/image/upload/**`,
    }] : [],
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

export default nextConfig;
