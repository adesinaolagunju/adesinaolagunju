import "server-only";

// Single source of truth for BFF proxy targets. A resource is accepted only
// when it appears here; no client-supplied path fragment reaches `new URL`.
const COLLECTIONS: Record<string, string> = {
  "overview": "overview", "dashboard": "dashboard", "profiles": "profiles", "identity": "identity", "attention": "attention",
  "analytics": "analytics", "audit": "audit", "privacy": "privacy",
  "contact-messages": "contact/messages",
  "career-organizations": "career/organizations",
  "career-education": "career/education",
  "career-experiences": "career/experiences",
  "career-skill-groups": "career/skill-groups",
  "career-skills": "career/skills",
  "career-credentials": "career/credentials",
  "portfolio-projects": "portfolio/projects",
  "writing-articles": "writing/articles",
  "writing-categories": "writing/categories",
  "writing-tags": "writing/tags",
  "gallery-entries": "gallery/entries",
  "gallery-albums": "gallery/albums",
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
  "editorial-enquiry-types": "editorial/enquiry-types",
  "editorial-testimonials": "editorial/testimonials",
  "editorial-links": "editorial/links",
  "editorial-stats": "editorial/stats",
  "editorial-process-steps": "editorial/process-steps",
  "editorial-faqs": "editorial/faqs",
  "editorial-awards": "editorial/awards",
  "editorial-languages": "editorial/languages",
  "editorial-speaking-topics": "editorial/speaking-topics",
  "editorial-books": "editorial/books",
  "editorial-quotes": "editorial/quotes",
  "social-links": "social-links",
  "theme": "theme",
  "theme-preview": "theme/preview",
  "site-chrome": "site-chrome",
  "home-layout": "home-layout",
  "site-text": "site-text",
  "site-pages": "site-pages",
  "site-features": "site-features",
  // Phase R9 part 2: how often each organisation and skill is used (read-only).
  "career-usage": "career/usage",
};

const DETAILS: Record<string, string> = {
  "contact-messages": "contact/messages",
  "profiles": "profiles", "identity": "identity",
  "career-organizations": "career/organizations",
  "career-education": "career/education",
  "career-experiences": "career/experiences",
  "career-skill-groups": "career/skill-groups",
  "career-skills": "career/skills",
  "career-credentials": "career/credentials",
  "portfolio-projects": "portfolio/projects",
  "writing-articles": "writing/articles",
  "writing-categories": "writing/categories",
  "writing-tags": "writing/tags",
  "gallery-entries": "gallery/entries",
  "gallery-albums": "gallery/albums",
  "professional-initiatives": "professional/initiatives",
  "professional-programmes": "professional/programmes",
  "professional-teaching": "professional/teaching",
  "professional-speaking": "professional/speaking",
  "professional-media": "professional/media",
  "editorial-influences": "editorial/influences",
  "editorial-services": "editorial/services",
  "editorial-testimonials": "editorial/testimonials",
  "editorial-links": "editorial/links",
  "editorial-stats": "editorial/stats",
  "editorial-process-steps": "editorial/process-steps",
  "editorial-faqs": "editorial/faqs",
  "editorial-awards": "editorial/awards",
  "editorial-languages": "editorial/languages",
  "editorial-speaking-topics": "editorial/speaking-topics",
  "editorial-books": "editorial/books",
  "editorial-quotes": "editorial/quotes",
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
