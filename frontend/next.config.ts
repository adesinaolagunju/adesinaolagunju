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

const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8001";
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3005";
validateUrl("BACKEND_URL", backendUrl);
validateUrl("NEXT_PUBLIC_SITE_URL", siteUrl);

if (process.env.NODE_ENV === "production") {
  for (const [name, value] of [["BACKEND_URL", backendUrl], ["NEXT_PUBLIC_SITE_URL", siteUrl]] as const) {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" && !["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)) {
      throw new Error(`${name} must use HTTPS outside loopback deployments`);
    }
  }
}

const serverOnlyNames = [
  "BACKEND_URL",
  "INTERNAL_AUTH_SECRET",
  "RESEND_API_KEY",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "ANALYTICS_INGEST_SECRET",
];
const publicLeaks = serverOnlyNames.filter((name) => process.env[`NEXT_PUBLIC_${name}`] !== undefined);
if (publicLeaks.length > 0) {
  throw new Error(`Server-only values must not use NEXT_PUBLIC_: ${publicLeaks.join(", ")}`);
}

function envFlag(value: string | undefined): boolean {
  return value === "1" || ["true", "yes", "on"].includes((value ?? "").toLowerCase());
}

// Vercel exposes VERCEL_ENV when system environment variables are enabled.
// PREVIEW_NOINDEX provides an explicit, owner-controlled fallback for preview
// projects where system environment variables are not enabled.
const isPreviewDeployment = envFlag(process.env.PREVIEW_NOINDEX) || process.env.VERCEL_ENV === "preview";

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
if (cloudName && !/^[a-zA-Z0-9_-]+$/.test(cloudName)) {
  throw new Error("CLOUDINARY_CLOUD_NAME is invalid");
}

const isDev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://res.cloudinary.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' https://res.cloudinary.com",
  "frame-src 'self' https://www.youtube-nocookie.com",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "worker-src 'self' blob:",
].join("; ");

const privateHeaders = [
  { key: "Cache-Control", value: "private, no-store" },
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const previewHeaders = isPreviewDeployment ? [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Cache-Control", value: "private, no-store" },
] : [];

// Public reads use the custom `public` cache profile (see lib/public-tags.ts).
// revalidate: how long a cached public page is served before a background refresh.
// expire: how long a cached copy can be served at all while the backend is down.
// PUBLIC_CACHE_REVALIDATE_SECONDS is a build-time test hook (e2e uses a short value
// to prove stale-on-error); leave it unset in production.
function boundedSeconds(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}
const publicRevalidate = boundedSeconds(process.env.PUBLIC_CACHE_REVALIDATE_SECONDS, 900, 1, 86400);
const publicExpire = 30 * 24 * 60 * 60;

const nextConfig: NextConfig = {
  /* config options here */
  cacheLife: {
    public: { stale: 300, revalidate: publicRevalidate, expire: publicExpire },
  },
  headers() {
    return [
      { source: "/:path*", headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        { key: "X-Frame-Options", value: "DENY" },
        ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
        ...previewHeaders,
      ] },
      { source: "/admin/:path*", headers: privateHeaders },
      { source: "/api/admin/:path*", headers: privateHeaders },
      { source: "/api/studio/:path*", headers: privateHeaders },
      { source: "/api/media/:path*", headers: privateHeaders },
      { source: "/api/analytics", headers: privateHeaders },
      // Phase R9: the Studio editor shows these pages in a frame beside the form. Same origin only; everything else
      // keeps frame-ancestors 'none' and DENY (the later rule wins for these paths).
      { source: "/admin/embed/:path*", headers: [
        { key: "Content-Security-Policy", value: csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'") },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
      ] },
    ];
  },
  async redirects() {
    return [
      { source: "/newsletter", destination: "/", permanent: true },
      { source: "/newsletter/:path*", destination: "/", permanent: true },
      // Phase 5a: old sections moved. Permanent (308); query strings are dropped.
      { source: "/writing", destination: "/insights", permanent: true },
      { source: "/writing/:slug", destination: "/insights/:slug", permanent: true },
      { source: "/articles", destination: "/insights", permanent: true },
      { source: "/articles/category/:slug", destination: "/topics/:slug", permanent: true },
      { source: "/articles/tag/:slug", destination: "/tags/:slug", permanent: true },
      { source: "/articles/:slug", destination: "/insights/:slug", permanent: true },
      { source: "/portfolio", destination: "/work", permanent: true },
      { source: "/portfolio/:slug", destination: "/work/:slug", permanent: true },
      // Phase 5b: identity, career, professional and PDF routes. Permanent (308); anchors are kept where a section exists.
      { source: "/profile", destination: "/about", permanent: true },
      { source: "/my-story", destination: "/about#story", permanent: true },
      { source: "/journey", destination: "/about#timeline", permanent: true },
      { source: "/philosophy", destination: "/about#philosophy", permanent: true },
      { source: "/vision", destination: "/about#philosophy", permanent: true },
      { source: "/influences", destination: "/about#influences", permanent: true },
      { source: "/education", destination: "/experience#education", permanent: true },
      { source: "/skills", destination: "/experience#skills", permanent: true },
      { source: "/certifications", destination: "/experience#credentials", permanent: true },
      { source: "/resume", destination: "/experience", permanent: true },
      { source: "/teaching", destination: "/initiatives#teaching", permanent: true },
      // "/speaking" is no longer redirected here: since R10 part 3 it is a page of its own (Features ▸ Speaking page).
      // While that page is switched off, the page itself sends visitors to /initiatives#speaking.
      { source: "/media", destination: "/initiatives#media", permanent: true },
      { source: "/knowledge", destination: "/", permanent: true },
      { source: "/api/resume/:slug", destination: "/resume.pdf", permanent: true },
      // Phase 6a: the Studio map. Permanent (308) redirects from every old admin URL.
      { source: "/admin/profiles", destination: "/admin/profile", permanent: true },
      { source: "/admin/profiles/:id", destination: "/admin/profile", permanent: true },
      { source: "/admin/profiles/:id/identity", destination: "/admin/profile#story", permanent: true },
      { source: "/admin/profiles/:id/career", destination: "/admin/experience", permanent: true },
      { source: "/admin/profiles/:id/portfolio", destination: "/admin/work", permanent: true },
      { source: "/admin/profiles/:id/social-links", destination: "/admin/profile#social", permanent: true },
      { source: "/admin/writing", destination: "/admin/insights", permanent: true },
      { source: "/admin/writing/new", destination: "/admin/insights/new", permanent: true },
      { source: "/admin/writing/:id", destination: "/admin/insights/:id", permanent: true },
      { source: "/admin/professional", destination: "/admin/initiatives", permanent: true },
      { source: "/admin/editorial", destination: "/admin/services", permanent: true },
      { source: "/admin/analytics", destination: "/admin/settings?tab=stats", permanent: true },
      { source: "/admin/privacy", destination: "/admin/settings?tab=privacy", permanent: true },
      { source: "/admin/security", destination: "/admin/settings?tab=security", permanent: true },
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    NEXT_PUBLIC_MEDIA_CLOUD_NAME: cloudName ?? "",
  },
  images: {
    // E2E builds only (E2E_UNOPTIMIZED_IMAGES=1): the fixture's Cloudinary IDs are fake, so the server-side
    // optimiser logged 404s for every render. Default builds keep the optimiser on.
    unoptimized: process.env.E2E_UNOPTIMIZED_IMAGES === "1",
    // Cloudinary delivery: f_auto, q_auto and a width per request (lib/cloudinary-loader.ts).
    loader: "custom",
    loaderFile: "./lib/cloudinary-loader.ts",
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
