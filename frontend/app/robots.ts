import type { MetadataRoute } from "next";
import { connection } from "next/server";

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  const preview = process.env.PREVIEW_NOINDEX === "True"
    || ["1", "true", "yes", "on"].includes((process.env.PREVIEW_NOINDEX ?? "").toLowerCase())
    || process.env.VERCEL_ENV === "preview";
  if (preview) return { rules: [{ userAgent: "*", disallow: "/" }] };

  const site = process.env.NEXT_PUBLIC_SITE_URL;
  let sitemap: string | undefined;
  try {
    if (site) sitemap = new URL("/sitemap.xml", site).href;
  } catch { /* No valid public site URL configured. */ }
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/newsletter", "/newsletter/"] },
      { userAgent: ["OAI-SearchBot", "Claude-SearchBot", "Googlebot"], allow: "/",
        disallow: ["/admin", "/api/", "/newsletter", "/newsletter/"] },
    ],
    ...(sitemap ? { sitemap } : {}),
  };
}
