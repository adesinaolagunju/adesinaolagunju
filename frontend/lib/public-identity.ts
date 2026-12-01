import "server-only";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
import { getPublicSite } from "@/lib/public-site";

export type IdentitySection = {
  kind: "chapter" | "acknowledgement" | "value" | "mission" | "vision" | "philosophy" | "milestone";
  slug: string; title: string; body: string; position: number;
  date_precision: "" | "year" | "month" | "day"; year: number | null; month: number | null; day: number | null;
};
export type PublicIdentity = {
  display_name: string; headline: string; bio: string;
  portrait: { url: string; alt: string; width: number; height: number } | null;
  sections: IdentitySection[];
};

export async function getPublicIdentity(): Promise<PublicIdentity | null> {
  const site = await getPublicSite();
  if (!site) return null;
  try {
    const response = await fetch(new URL(`/api/v1/public/identity/${site.slug}`, publicBackendUrl), {
      cache: "no-store", redirect: "error", signal: publicAbortSignal(),
    });
    if (!response.ok) return null;
    const value: unknown = await response.json();
    if (!value || typeof value !== "object" || !("display_name" in value) || typeof value.display_name !== "string" ||
        !("headline" in value) || typeof value.headline !== "string" || !("bio" in value) || typeof value.bio !== "string" ||
        !("sections" in value) || !Array.isArray(value.sections)) return null;
    const data = value as PublicIdentity;
    if (data.portrait) {
      try {
        const url = new URL(data.portrait.url);
        const cloud = process.env.CLOUDINARY_CLOUD_NAME;
        if (!cloud || url.protocol !== "https:" || url.hostname !== "res.cloudinary.com" ||
            !url.pathname.startsWith(`/${cloud}/image/upload/`)) data.portrait = null;
      } catch { data.portrait = null; }
    }
    return data;
  } catch { return null; }
}
