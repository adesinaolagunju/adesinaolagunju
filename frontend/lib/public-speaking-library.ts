import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isDeferred, isRecord, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { parseLibrary, parseSpeaking, type LibraryPage, type SpeakingPage } from "@/lib/speaking-library";
import { siteProfile } from "@/lib/site-profile";

/** Phase R10 part 3: /speaking (notFound until switched on). Talks are speaking events, so it also carries the professional tag. */
export async function getSpeakingPage(): Promise<Settled<SpeakingPage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial, PUBLIC_TAGS.professional);
  const site = await siteProfile();
  if (!site.ok) {
    if (isDeferred(site)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return site as Settled<SpeakingPage>;
  }
  const slug = site.data;
  const result = await fetchPublic(`/api/v1/public/speaking/${slug}`, (value): value is Record<string, unknown> => isRecord(value));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<SpeakingPage>;
  return { ok: true, data: parseSpeaking(result.data) };
}

/** Phase R10 part 3: /library (notFound until switched on). */
export async function getLibraryPage(): Promise<Settled<LibraryPage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial);
  const site = await siteProfile();
  if (!site.ok) {
    if (isDeferred(site)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return site as Settled<LibraryPage>;
  }
  const slug = site.data;
  const result = await fetchPublic(`/api/v1/public/library/${slug}`, (value): value is Record<string, unknown> => isRecord(value));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<LibraryPage>;
  return { ok: true, data: parseLibrary(result.data) };
}
