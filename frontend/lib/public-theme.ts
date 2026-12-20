import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isDeferred, isRecord } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { cleanTheme, ORIGINAL_THEME, type PublicTheme } from "@/lib/theme-tokens";
import { siteProfile } from "@/lib/site-profile";

/**
 * The published theme (Studio > Appearance), cached with the site. Never throws: when the backend is slow or
 * unavailable the Original preset is used (and cached only briefly), so styling can never take a page down.
 */
export async function getPublicTheme(): Promise<PublicTheme> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site, PUBLIC_TAGS.theme);
  let slug: string;
  try {
    const site = await siteProfile();
    if (!site.ok) {
      if (isDeferred(site)) cacheLife({ stale: 60, revalidate: 60, expire: 300 }); else cacheLife("public");
      return ORIGINAL_THEME;
    }
    slug = site.data;
  } catch {
    cacheLife({ stale: 60, revalidate: 60, expire: 300 });
    return ORIGINAL_THEME;
  }
  try {
    const result = await fetchPublic(`/api/v1/public/theme/${encodeURIComponent(slug)}`,
      (value): value is Record<string, unknown> => isRecord(value) && isRecord(value.light) && isRecord(value.dark));
    if (isDeferred(result) || !result.ok) {
      cacheLife({ stale: 60, revalidate: 60, expire: 300 });
      return ORIGINAL_THEME;
    }
    cacheLife("public");
    return cleanTheme(result.data);
  } catch {
    cacheLife({ stale: 60, revalidate: 60, expire: 300 });
    return ORIGINAL_THEME;
  }
}
