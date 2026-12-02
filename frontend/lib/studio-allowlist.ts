import "server-only";

// Single source of truth for BFF proxy targets. A resource is accepted only
// when it appears here; no client-supplied path fragment reaches `new URL`.
const COLLECTIONS: Record<string, string> = {
  "overview": "overview", "profiles": "profiles", "identity": "identity",
  "analytics": "analytics", "audit": "audit", "privacy": "privacy",
  "contact-messages": "contact/messages",
  "newsletter-subscribers": "newsletter/subscribers",
  "newsletter-campaigns": "newsletter/campaigns",
  "newsletter-overview": "newsletter/overview",
  "newsletter-suppressions": "newsletter/suppressions",
  "newsletter-config": "newsletter/config",
  "newsletter-deliveries": "newsletter/deliveries",
  "career-organizations": "career/organizations",
  "career-education": "career/education",
  "career-experiences": "career/experiences",
  "career-skill-groups": "career/skill-groups",
  "career-skills": "career/skills",
  "career-credentials": "career/credentials",
  "portfolio-projects": "portfolio/projects",
  "portfolio-technologies": "portfolio/technologies",
  "writing-articles": "writing/articles",
  "writing-categories": "writing/categories",
  "writing-tags": "writing/tags",
  "gallery-entries": "gallery/entries",
  "gallery-albums": "gallery/albums",
  "gallery-categories": "gallery/categories",
  "gallery-tags": "gallery/tags",
  "gallery-create": "gallery/batch/create",
  "gallery-reorder": "gallery/batch/reorder",
  "gallery-publish": "gallery/batch/publish",
  "professional-initiatives": "professional/initiatives",
  "professional-programmes": "professional/programmes",
  "professional-teaching": "professional/teaching",
  "professional-speaking": "professional/speaking",
  "professional-media": "professional/media",
  "editorial-influences": "editorial/influences",
  "editorial-services": "editorial/services",
  "social-links": "social-links",
};

const DETAILS: Record<string, string> = {
  "contact-messages": "contact/messages",
  "newsletter-campaigns": "newsletter/campaigns",
  "newsletter-subscribers": "newsletter/subscribers",
  "newsletter-suppressions": "newsletter/suppressions",
  "profiles": "profiles", "identity": "identity",
  "career-organizations": "career/organizations",
  "career-education": "career/education",
  "career-experiences": "career/experiences",
  "career-skill-groups": "career/skill-groups",
  "career-skills": "career/skills",
  "career-credentials": "career/credentials",
  "portfolio-projects": "portfolio/projects",
  "portfolio-technologies": "portfolio/technologies",
  "writing-articles": "writing/articles",
  "writing-categories": "writing/categories",
  "writing-tags": "writing/tags",
  "gallery-entries": "gallery/entries",
  "gallery-albums": "gallery/albums",
  "gallery-categories": "gallery/categories",
  "gallery-tags": "gallery/tags",
  "professional-initiatives": "professional/initiatives",
  "professional-programmes": "professional/programmes",
  "professional-teaching": "professional/teaching",
  "professional-speaking": "professional/speaking",
  "professional-media": "professional/media",
  "editorial-influences": "editorial/influences",
  "editorial-services": "editorial/services",
  "social-links": "social-links",
};

const ID = /^[1-9]\d{0,9}$/;

export function collectionPath(resource: string): string | null {
  const target = COLLECTIONS[resource];
  return target ? `/api/v1/admin/${target}` : null;
}

export function detailPath(resource: string, id: string): string | null {
  if (!ID.test(id)) return null;
  const target = DETAILS[resource];
  return target ? `/api/v1/admin/${target}/${id}` : null;
}

export function isCollectionWrite(resource: string): boolean {
  return Boolean(COLLECTIONS[resource]) && resource !== "overview";
}
