import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, fetchPublicPdf, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { safeExternalUrl, safeMediaUrl, type PublicCareer, type PublicCredential, type PublicEducation,
  type PublicExperience, type PublicMedia, type PublicSkillGroup } from "@/lib/career";
import { getPublicSite } from "@/lib/public-site";

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function media(value: unknown): PublicMedia | null {
  if (!record(value)) return null;
  const url = safeMediaUrl(value.url);
  if (!url || typeof value.alt !== "string" || typeof value.width !== "number" || typeof value.height !== "number") return null;
  return { url, alt: value.alt, width: value.width, height: value.height,
    caption: typeof value.caption === "string" ? value.caption : "",
    credit: typeof value.credit === "string" ? value.credit : "" };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function namedSkills(value: unknown): { slug: string; name: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => record(item) && typeof item.slug === "string" && typeof item.name === "string"
    ? [{ slug: item.slug, name: item.name }] : []);
}

function experience(value: unknown): PublicExperience | null {
  if (!record(value) || typeof value.slug !== "string" || typeof value.role !== "string") return null;
  return {
    slug: value.slug, role: value.role,
    organization: typeof value.organization === "string" ? value.organization : null,
    employment_type: typeof value.employment_type === "string" ? value.employment_type : "",
    location: typeof value.location === "string" ? value.location : null,
    summary: typeof value.summary === "string" ? value.summary : "",
    achievements: strings(value.achievements),
    is_current: value.is_current === true, is_redacted: value.is_redacted === true,
    start_precision: typeof value.start_precision === "string" ? value.start_precision : "",
    start_year: typeof value.start_year === "number" ? value.start_year : null,
    start_month: typeof value.start_month === "number" ? value.start_month : null,
    start_day: typeof value.start_day === "number" ? value.start_day : null,
    end_precision: typeof value.end_precision === "string" ? value.end_precision : "",
    end_year: typeof value.end_year === "number" ? value.end_year : null,
    end_month: typeof value.end_month === "number" ? value.end_month : null,
    end_day: typeof value.end_day === "number" ? value.end_day : null,
    verified_url: safeExternalUrl(value.verified_url), skills: namedSkills(value.skills),
    media: media(value.media),
  } as PublicExperience;
}

function education(value: unknown): PublicEducation | null {
  if (!record(value) || typeof value.slug !== "string" || typeof value.degree !== "string") return null;
  return {
    slug: value.slug, degree: value.degree,
    field_of_study: typeof value.field_of_study === "string" ? value.field_of_study : "",
    organization: typeof value.organization === "string" ? value.organization : null,
    location: typeof value.location === "string" ? value.location : "",
    summary: typeof value.summary === "string" ? value.summary : "",
    achievements: strings(value.achievements), is_current: value.is_current === true,
    start_precision: typeof value.start_precision === "string" ? value.start_precision : "",
    start_year: typeof value.start_year === "number" ? value.start_year : null,
    start_month: typeof value.start_month === "number" ? value.start_month : null,
    start_day: typeof value.start_day === "number" ? value.start_day : null,
    end_precision: typeof value.end_precision === "string" ? value.end_precision : "",
    end_year: typeof value.end_year === "number" ? value.end_year : null,
    end_month: typeof value.end_month === "number" ? value.end_month : null,
    end_day: typeof value.end_day === "number" ? value.end_day : null,
    verified_url: safeExternalUrl(value.verified_url) ?? "",
    media: media(value.media),
  } as PublicEducation;
}

function skillGroups(value: unknown): PublicSkillGroup[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((group) => {
    if (!record(group) || typeof group.slug !== "string" || typeof group.name !== "string") return [];
    const skills = Array.isArray(group.skills) ? group.skills.flatMap((skill) =>
      record(skill) && typeof skill.slug === "string" && typeof skill.name === "string" ? [{
        slug: skill.slug, name: skill.name,
        description: typeof skill.description === "string" ? skill.description : "",
        position: typeof skill.position === "number" ? skill.position : 0,
        is_featured: skill.is_featured === true,
      }] : []) : [];
    return [{ slug: group.slug, name: group.name,
      description: typeof group.description === "string" ? group.description : "",
      position: typeof group.position === "number" ? group.position : 0, skills }] as PublicSkillGroup[];
  });
}

function credential(value: unknown): PublicCredential | null {
  if (!record(value) || typeof value.slug !== "string" || typeof value.title !== "string") return null;
  return {
    slug: value.slug, title: value.title,
    issuer: typeof value.issuer === "string" ? value.issuer : null,
    credential_id: typeof value.credential_id === "string" ? value.credential_id : "",
    credential_type: typeof value.credential_type === "string" ? value.credential_type : "",
    description: typeof value.description === "string" ? value.description : "",
    achievements: strings(value.achievements),
    verification_status: value.verification_status === "verified" ? "verified" : "unverified",
    verified_url: safeExternalUrl(value.verified_url),
    issued_precision: typeof value.issued_precision === "string" ? value.issued_precision : "",
    issued_year: typeof value.issued_year === "number" ? value.issued_year : null,
    issued_month: typeof value.issued_month === "number" ? value.issued_month : null,
    issued_day: typeof value.issued_day === "number" ? value.issued_day : null,
    expires_precision: typeof value.expires_precision === "string" ? value.expires_precision : "",
    expires_year: typeof value.expires_year === "number" ? value.expires_year : null,
    expires_month: typeof value.expires_month === "number" ? value.expires_month : null,
    expires_day: typeof value.expires_day === "number" ? value.expires_day : null,
    skills: namedSkills(value.skills), media: media(value.media),
  } as PublicCredential;
}

function validCareer(value: unknown): value is Record<string, unknown> {
  return record(value) && typeof value.display_name === "string" && typeof value.headline === "string" &&
    Array.isArray(value.navigation) && Array.isArray(value.experiences) && Array.isArray(value.education) &&
    Array.isArray(value.skill_groups) && Array.isArray(value.credentials);
}

/** Career (experience, education, skills, credentials). Depends on the site slug, so it carries the site tag. */
export async function getPublicCareer(): Promise<Settled<PublicCareer>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.career, PUBLIC_TAGS.site);
  const siteResult = await getPublicSite();
  if (!siteResult.ok) {
    if (isDeferred(siteResult)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return siteResult;
  }
  const site = siteResult.data;
  const result = await fetchPublic(`/api/v1/public/career/${site.slug}`, (value): value is Record<string, unknown> =>
    validCareer(value) && value.slug === site.slug);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result;
  const value = result.data;
  return {
    ok: true,
    data: {
      slug: site.slug, display_name: value.display_name as string, headline: value.headline as string,
      navigation: (value.navigation as unknown[]).filter((item): item is string => typeof item === "string"),
      experiences: (value.experiences as unknown[]).flatMap((item) => experience(item) ?? []),
      education: (value.education as unknown[]).flatMap((item) => education(item) ?? []),
      skill_groups: skillGroups(value.skill_groups),
      credentials: (value.credentials as unknown[]).flatMap((item) => credential(item) ?? []),
    } as PublicCareer,
  };
}

/** The résumé PDF bytes, cached with the career data. */
export async function getResumePdf(slug: string): Promise<Settled<{ bytes: ArrayBuffer; filename: string }>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.career);
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  const result = await fetchPublicPdf(`/api/v1/public/resume/${slug}/pdf`);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}
