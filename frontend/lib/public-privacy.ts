import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import type { PrivacySnapshot } from "./analytics";

export async function getPrivacySnapshot(): Promise<Settled<PrivacySnapshot>> {
  "use cache: remote";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site);
  const result = await fetchPublic("/api/v1/public/privacy", (value): value is PrivacySnapshot => isRecord(value) &&
    typeof value.collection_active === "boolean" && Array.isArray(value.data_categories) &&
    Array.isArray(value.not_collected) && typeof value.updated_at === "string");
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}
