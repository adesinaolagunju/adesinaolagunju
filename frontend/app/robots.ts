import type { MetadataRoute } from "next";

// Every crawler the owner wants to read the public site, including AI crawlers and AI search agents.
// The same allow and disallow lines are repeated in each named group (a named group overrides "*").
export const CRAWLERS = [
  "Googlebot", "Google-Extended", "Bingbot", "DuckDuckBot", "YandexBot", "Baiduspider", "Applebot", "Applebot-Extended",
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot",
  "Perplexity-User", "CCBot", "Meta-ExternalAgent", "Amazonbot", "Bytespider", "cohere-ai", "DeepSeekBot",
] as const;

/** Private areas, kept out of every index. Search results are noindex, so they are not crawled either. */
export const PRIVATE_PATHS = ["/admin", "/api/", "/search"] as const;

/**
 * robots.txt is static: the sitemap line uses the configured public site URL. Preview deployments disallow
 * everything (PREVIEW_NOINDEX, or Vercel's preview environment, is read at build time).
 */
export function robotsRules(preview: boolean, site: string | undefined): MetadataRoute.Robots {
  if (preview) return { rules: [{ userAgent: "*", disallow: "/" }] };
  let sitemap: string | undefined;
  try {
    if (site) sitemap = new URL("/sitemap.xml", site).href;
  } catch { /* No valid public site URL configured. */ }
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] },
      ...CRAWLERS.map((userAgent) => ({ userAgent, allow: "/", disallow: [...PRIVATE_PATHS] })),
    ],
    ...(sitemap ? { sitemap } : {}),
  };
}

export default function robots(): MetadataRoute.Robots {
  const preview = ["1", "true", "yes", "on"].includes((process.env.PREVIEW_NOINDEX ?? "").toLowerCase())
    || process.env.VERCEL_ENV === "preview";
  return robotsRules(preview, process.env.NEXT_PUBLIC_SITE_URL);
}
