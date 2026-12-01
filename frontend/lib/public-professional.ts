import "server-only";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
import { connection } from "next/server";

export type ProfessionalItem = {
  title: string; slug: string; description: string; start_date: string | null; end_date: string | null;
  public_url: string; image: { url: string; alt: string; width: number; height: number } | null;
  video_id: string; attachment_url: string | null; metric: { label: string; value: string } | null;
  launch_date?: string | null; duration_weeks?: number | null; areas?: string[]; certificates?: string[];
  location?: string; outlet?: string;
};
export async function getProfessional(kind: "initiatives" | "programmes" | "teaching" | "speaking" | "media"): Promise<ProfessionalItem[]> {
  await connection();
  try {
    const response = await fetch(new URL(`/api/v1/public/professional/${kind}`, publicBackendUrl),
      { cache: "no-store", redirect: "error", signal: publicAbortSignal() });
    if (!response.ok) return [];
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("results" in data) || !Array.isArray(data.results)) return [];
    return data.results as ProfessionalItem[];
  } catch { return []; }
}
