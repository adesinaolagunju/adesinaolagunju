import type { PublicCareer } from "@/lib/career";
import type { IdentitySection } from "@/lib/public-identity";
import type { PublicPortfolio } from "@/lib/portfolio";
import type { ProfilePreview } from "@/lib/content";

export type AdminProfilePreviewPayload = {
  profile: ProfilePreview;
  portrait: { url: string; alt: string; width: number; height: number } | null;
  identity_sections: Array<IdentitySection & { status?: string; approved?: boolean; is_private?: boolean; publish_at?: string | null }>;
  career: PublicCareer | null;
  portfolio: PublicPortfolio | null;
};

function record(v: unknown): v is Record<string, unknown> { return !!v && typeof v === "object" && !Array.isArray(v); }

export function normalizeProfilePreview(v: unknown): AdminProfilePreviewPayload | null {
  if (!record(v) || !record(v.profile)) return null;
  const p = v.profile;
  if (typeof p.id !== "number" || typeof p.slug !== "string" || typeof p.display_name !== "string") return null;
  const profile: ProfilePreview = {
    id: p.id, slug: p.slug, display_name: p.display_name,
    headline: typeof p.headline === "string" ? p.headline : "",
    bio: typeof p.bio === "string" ? p.bio : "",
    status: (typeof p.status === "string" ? p.status : "draft") as ProfilePreview["status"],
    approved: p.approved === true,
    publish_at: typeof p.publish_at === "string" ? p.publish_at : null,
    revision: typeof p.revision === "number" ? p.revision : 1,
  };
  const portrait = record(v.portrait) && typeof v.portrait.url === "string" && typeof v.portrait.alt === "string" && typeof v.portrait.width === "number" && typeof v.portrait.height === "number"
    ? { url: v.portrait.url, alt: v.portrait.alt, width: v.portrait.width, height: v.portrait.height } : null;
  const identity_sections = Array.isArray(v.identity_sections) ? v.identity_sections.flatMap((s) => {
    if (!record(s) || typeof s.kind !== "string" || typeof s.slug !== "string" || typeof s.title !== "string") return [];
    return [{
      kind: s.kind as IdentitySection["kind"], slug: s.slug, title: s.title,
      body: typeof s.body === "string" ? s.body : "", position: typeof s.position === "number" ? s.position : 0,
      date_precision: (typeof s.date_precision === "string" ? s.date_precision : "") as IdentitySection["date_precision"],
      year: typeof s.year === "number" ? s.year : null, month: typeof s.month === "number" ? s.month : null, day: typeof s.day === "number" ? s.day : null,
      status: typeof s.status === "string" ? s.status : undefined, approved: s.approved === true, is_private: s.is_private === true,
      publish_at: typeof s.publish_at === "string" ? s.publish_at : null,
    }];
  }) : [];
  const career = record(v.career) ? (v.career as unknown as PublicCareer) : null;
  const portfolio = record(v.portfolio) ? (v.portfolio as unknown as PublicPortfolio) : null;
  return { profile, portrait, identity_sections, career, portfolio };
}
