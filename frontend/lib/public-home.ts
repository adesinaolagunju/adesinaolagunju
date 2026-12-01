import "server-only";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
import { connection } from "next/server";

export type HomeImage = { url: string; alt: string; width: number; height: number; focal_x: number; focal_y: number };
export type HomeCard = { title: string; slug: string; description: string; image: HomeImage | null };
export type Homepage = { name: string; headline: string; bio: string; portrait: HomeImage | null;
  projects: HomeCard[]; articles: HomeCard[]; photos: HomeCard[]; initiatives: HomeCard[]; programmes: HomeCard[];
  milestones: { title: string; body: string; year?: number | null }[]; philosophy: { title: string; body: string } | null;
  enquiry_url: string };

export async function getHomepage(): Promise<Homepage | null> {
  await connection();
  try {
    const response = await fetch(new URL("/api/v1/public/homepage", publicBackendUrl),
      { cache: "no-store", redirect: "error", signal: publicAbortSignal() });
    if (!response.ok) return null;
    const value: unknown = await response.json();
    if (!value || typeof value !== "object" || !("name" in value) || typeof value.name !== "string" ||
        !("projects" in value) || !Array.isArray(value.projects) || !("articles" in value) || !Array.isArray(value.articles) ||
        !("photos" in value) || !Array.isArray(value.photos) || !("initiatives" in value) || !Array.isArray(value.initiatives) ||
        !("programmes" in value) || !Array.isArray(value.programmes) || !("milestones" in value) || !Array.isArray(value.milestones)) return null;
    return value as Homepage;
  } catch { return null; }
}
