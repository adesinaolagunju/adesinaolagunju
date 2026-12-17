import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isDeferred, isRecord, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { NO_EXTRAS, parseExtras, type Extras } from "@/lib/extras";

/** Phase R10 part 2: How I work steps, and FAQ, awards and languages when switched on. */
export async function getExtras(): Promise<Settled<Extras>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial);
  const result = await fetchPublic("/api/v1/public/extras", (value): value is Record<string, unknown> => isRecord(value));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<Extras>;
  return { ok: true, data: parseExtras(result.data) };
}

/** Extras must never take a page down: a failed read shows none (and the default steps). */
export async function extrasOrNone(): Promise<Extras> {
  try {
    const result = await getExtras();
    return result.ok ? result.data : NO_EXTRAS;
  } catch {
    return NO_EXTRAS;
  }
}
