import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type ProfessionalItem = {
  title: string; slug: string; description: string; start_date: string | null; end_date: string | null;
  public_url: string; image: { url: string; alt: string; width: number; height: number } | null;
  video_id: string; attachment_url: string | null; metric: { label: string; value: string } | null;
  launch_date?: string | null; duration_weeks?: number | null; areas?: string[]; certificates?: string[]; initiative?: { slug: string; title: string } | null;
  location?: string; outlet?: string; stage?: "active" | "experiment" | "future";
};

export async function getProfessional(kind: "initiatives" | "programmes" | "teaching" | "speaking" | "media"): Promise<Settled<ProfessionalItem[]>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.professional);
  const result = await fetchPublic(`/api/v1/public/professional/${kind}`,
    (value): value is { results: ProfessionalItem[] } => isRecord(value) && Array.isArray(value.results));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<ProfessionalItem[]>;
  return { ok: true, data: result.data.results };
}
