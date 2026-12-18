import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isDeferred, isRecord, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { parseLibrary, parseSpeaking, type LibraryPage, type SpeakingPage } from "@/lib/speaking-library";

function profileSlug(): string {
  const slug = process.env.SITE_PROFILE_SLUG ?? "";
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) throw new Error("SITE_PROFILE_SLUG is not configured.");
  return slug;
}

/** Phase R10 part 3: /speaking (notFound until switched on). Talks are speaking events, so it also carries the professional tag. */
export async function getSpeakingPage(): Promise<Settled<SpeakingPage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial, PUBLIC_TAGS.professional);
  const result = await fetchPublic(`/api/v1/public/speaking/${profileSlug()}`, (value): value is Record<string, unknown> => isRecord(value));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<SpeakingPage>;
  return { ok: true, data: parseSpeaking(result.data) };
}

/** Phase R10 part 3: /library (notFound until switched on). */
export async function getLibraryPage(): Promise<Settled<LibraryPage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial);
  const result = await fetchPublic(`/api/v1/public/library/${profileSlug()}`, (value): value is Record<string, unknown> => isRecord(value));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<LibraryPage>;
  return { ok: true, data: parseLibrary(result.data) };
}
