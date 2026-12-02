import "server-only";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getPublicSite } from "./public-site";

export function siteOrigin(): string {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
    return url.origin;
  } catch { return "http://localhost:3000"; }
}

export function canonical(path: string): string {
  return new URL(path, siteOrigin()).href;
}

export function pageMetadata(title: string, path: string, description?: string): Metadata {
  const url = canonical(path);
  return { title, ...(description ? { description } : {}), alternates: { canonical: url },
    openGraph: { type: "website", title, url, ...(description ? { description } : {}) },
    twitter: { card: "summary", title, ...(description ? { description } : {}) } };
}

type Identity = {
  slug: string; name: string; headline: string; description: string; same_as: string[];
  education: { name: string }[]; credentials: { name: string; issuer: string | null; slug: string }[];
  works: { title: string; path: string }[];
  qualifications: { name: string; field: string }[];
  experience: { role: string; organization: string | null; current: boolean }[];
  initiatives: { title: string; path: string }[];
  skills: string[]; portrait: string | null; contact_email?: string;
};

export async function getStructuredIdentity(): Promise<Identity | null> {
  await connection();
  const site = await getPublicSite();
  if (!site) return null;
  try {
    const response = await fetch(new URL(`/api/v1/public/structured-identity/${encodeURIComponent(site.slug)}`,
      publicBackendUrl), { cache: "no-store", signal: publicAbortSignal() });
    if (!response.ok) return null;
    const data = await response.json() as Identity;
    return data.slug === site.slug && Array.isArray(data.same_as) && Array.isArray(data.education)
      && Array.isArray(data.credentials) && Array.isArray(data.works) ? data : null;
  } catch { return null; }
}

export function personSchema(identity: Identity) {
  return {
    "@type": "Person", "@id": `${canonical("/profile")}#person`, name: identity.name,
    url: canonical("/profile"),
    ...(identity.description ? { description: identity.description } : {}),
    ...(identity.portrait ? { image: identity.portrait } : {}),
    ...(identity.same_as.length ? { sameAs: identity.same_as } : {}),
    ...(identity.education.length ? { alumniOf: identity.education.map((item) =>
      ({ "@type": "EducationalOrganization", name: item.name })) } : {}),
    ...(identity.credentials.length || identity.qualifications?.length ? { hasCredential: [...identity.credentials.map((item) =>
      ({ "@type": "EducationalOccupationalCredential", name: item.name,
        ...(item.issuer ? { recognizedBy: { "@type": "Organization", name: item.issuer } } : {}) })),
      ...(identity.qualifications ?? []).map((item) => ({ "@type": "EducationalOccupationalCredential", name: item.name }))] } : {}),
    ...(identity.experience?.length ? { hasOccupation: identity.experience.map((item) =>
      ({ "@type": "Occupation", name: item.role })) } : {}),
    ...(identity.experience?.some((item) => item.current && item.organization) ? { worksFor: identity.experience
      .filter((item) => item.current && item.organization).map((item) => ({ "@type": "Organization", name: item.organization })) } : {}),
    ...(identity.skills?.length ? { knowsAbout: identity.skills } : {}),
    ...(identity.contact_email ? { contactPoint: [{ "@type": "ContactPoint", email: identity.contact_email, contactType: "inquiries" }] } : {}),
    ...(identity.works.length ? { subjectOf: identity.works.map((item) =>
      ({ "@type": "CreativeWork", name: item.title, url: canonical(item.path) })) } : {}),
  };
}
