import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type EditorialItem = {
  name: string; slug: string; contribution: string; category: string; public_url: string;
  book_title?: string; book_url?: string; enquiry_url?: string; available?: boolean;
};

export async function getEditorial(kind: "influences" | "services"): Promise<Settled<EditorialItem[]>> {
  "use cache: remote";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial);
  const result = await fetchPublic(`/api/v1/public/${kind}`,
    (value): value is { results: EditorialItem[] } => isRecord(value) && Array.isArray(value.results));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<EditorialItem[]>;
  return { ok: true, data: result.data.results };
}
