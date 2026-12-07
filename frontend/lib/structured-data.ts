/**
 * Structured data (JSON-LD) builders. Pure: no reads, no environment. Every input is already published data, and a
 * node whose required data is missing is returned as null (the page omits it). Empty strings, empty arrays and
 * null values are removed from every node, so nothing is ever filled with a placeholder.
 */

export const SCHEMA_CONTEXT = "https://schema.org";
export const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

type Json = Record<string, unknown>;

/** Removes undefined, empty strings, empty arrays and empty objects, recursively. Numbers and booleans are kept. */
function clean(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") return value.trim() ? value : undefined;
  if (Array.isArray(value)) {
    const items = value.map(clean).filter((item) => item !== undefined);
    return items.length ? items : undefined;
  }
  if (typeof value === "object") {
    const out: Json = {};
    for (const [key, item] of Object.entries(value)) {
      const cleaned = clean(item);
      if (cleaned !== undefined) out[key] = cleaned;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value;
}

/** A top-level node: cleaned, or null when nothing is left. */
function node(value: Json): Json | null {
  const cleaned = clean({ "@context": SCHEMA_CONTEXT, ...value });
  return cleaned && typeof cleaned === "object" ? (cleaned as Json) : null;
}

function ref(id: string): Json {
  return { "@id": id };
}

/** The site origin without a trailing slash, when it is an absolute http(s) origin; otherwise null. */
export function absoluteOrigin(origin: string): string | null {
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** An absolute http(s) URL, or undefined. Used for every URL a node carries. */
export function absoluteUrl(value: unknown, base?: string): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim(), base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Trims to at most `max` characters at a word boundary, with no ellipsis (the text is cut, never invented). */
export function clipText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > 0 ? cut.slice(0, space) : clean.slice(0, max)).replace(/[\s,;:.-]+$/, "");
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

/** A date at the precision the owner gave: "YYYY", "YYYY-MM" or "YYYY-MM-DD" (null when the year is missing). */
export function partialDate(precision: string, year: number | null, month: number | null, day: number | null): string | null {
  if (!year || year < 1000 || year > 9999) return null;
  const y = String(year).padStart(4, "0");
  if (precision === "year") return y;
  if (precision === "month" && month && month >= 1 && month <= 12) return `${y}-${String(month).padStart(2, "0")}`;
  if (precision === "day" && month && day && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Site and owner
// ---------------------------------------------------------------------------

export function personId(origin: string): string {
  return `${origin}/about#person`;
}

export function websiteId(origin: string): string {
  return `${origin}/#website`;
}

/** WebSite (every page, from the root layout). The owner's name and the site search. */
export function websiteNode(origin: string, name: string): Json | null {
  const o = absoluteOrigin(origin);
  if (!o || !name.trim()) return null;
  return node({
    "@type": "WebSite", "@id": websiteId(o), name, url: `${o}/`, inLanguage: "en-GB",
    publisher: ref(personId(o)),
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${o}/search?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  });
}

export type PersonInput = {
  origin: string; name: string; headline: string; description: string; image?: string; sameAs: string[];
  skills: string[]; topics: string[]; education: string[]; credentials: { name: string; issuer: string | null; url: string | null }[];
  experience: { organization: string | null; current: boolean }[]; location: string; email: string;
};

/** Person (the /about page, as the ProfilePage's mainEntity). Every property is from published data. */
export function personNode(input: PersonInput): Json | null {
  const o = absoluteOrigin(input.origin);
  if (!o || !input.name.trim()) return null;
  const knowsAbout = unique([...input.skills, ...input.topics].map((item) => item.trim()).filter(Boolean)).slice(0, 30);
  const worksFor = unique(input.experience.filter((item) => item.current && item.organization)
    .map((item) => item.organization as string));
  const person = {
    "@type": "Person", "@id": personId(o), name: input.name, url: `${o}/about`,
    image: absoluteUrl(input.image),
    description: input.description,
    jobTitle: input.headline,
    sameAs: unique(input.sameAs.map((url) => absoluteUrl(url)).filter((url): url is string => Boolean(url))),
    knowsAbout,
    alumniOf: unique(input.education).map((name) => ({ "@type": "EducationalOrganization", name })),
    hasCredential: input.credentials.map((item) => ({
      "@type": "EducationalOccupationalCredential", name: item.name,
      ...(item.issuer ? { recognizedBy: { "@type": "Organization", name: item.issuer } } : {}),
      url: absoluteUrl(item.url),
    })),
    worksFor: worksFor.map((name) => ({ "@type": "Organization", name })),
    homeLocation: input.location ? { "@type": "Place", name: input.location } : undefined,
    email: input.email || undefined,
  };
  const cleaned = clean(person);
  return cleaned && typeof cleaned === "object" ? (cleaned as Json) : null;
}

/** ProfilePage for /about, with the Person embedded as mainEntity. */
export function profilePageNode(origin: string, person: Json | null, dateModified: string | null): Json | null {
  const o = absoluteOrigin(origin);
  if (!o || !person) return null;
  return node({
    "@type": "ProfilePage", "@id": `${o}/about`, url: `${o}/about`, mainEntity: person,
    dateModified: dateModified ?? undefined, isPartOf: ref(websiteId(o)), inLanguage: "en-GB",
  });
}

/** WebPage for /experience: about the owner. */
export function webPageNode(input: { origin: string; path: string; name: string; description: string }): Json | null {
  const o = absoluteOrigin(input.origin);
  if (!o) return null;
  const url = `${o}${input.path}`;
  return node({
    "@type": "WebPage", "@id": url, url, name: input.name, description: clipText(input.description, 300),
    about: ref(personId(o)), isPartOf: ref(websiteId(o)), inLanguage: "en-GB",
  });
}

/** CollectionPage for a list page, with its items (at most 100, in order). */
export function collectionPageNode(input: {
  origin: string; path: string; name: string; description: string; items: { url: string; name: string }[];
}): Json | null {
  const o = absoluteOrigin(input.origin);
  if (!o || !input.name.trim()) return null;
  const url = `${o}${input.path}`;
  const items = input.items.map((item) => ({ url: absoluteUrl(item.url), name: item.name.trim() }))
    .filter((item): item is { url: string; name: string } => Boolean(item.url) && Boolean(item.name))
    .slice(0, 100);
  return node({
    "@type": "CollectionPage", "@id": url, url, name: input.name, description: clipText(input.description, 300),
    isPartOf: ref(websiteId(o)), inLanguage: "en-GB",
    mainEntity: items.length ? {
      "@type": "ItemList",
      itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, url: item.url, name: item.name })),
    } : undefined,
  });
}

/** BreadcrumbList, matching the visible breadcrumbs. Items without a name or URL are dropped. */
export function breadcrumbNode(items: { name: string; url: string }[]): Json | null {
  const valid = items.map((item) => ({ name: item.name.trim(), item: absoluteUrl(item.url) }))
    .filter((item): item is { name: string; item: string } => Boolean(item.name) && Boolean(item.item));
  if (valid.length === 0) return null;
  return node({
    "@type": "BreadcrumbList",
    itemListElement: valid.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.item })),
  });
}

// ---------------------------------------------------------------------------
// Writing and work
// ---------------------------------------------------------------------------

/** BlogPosting for an article. The headline is at most 110 characters. Author and publisher are the owner (Person @id). */
export function blogPostingNode(input: {
  origin: string; url: string; headline: string; description: string; image?: string; imageWidth?: number; imageHeight?: number;
  datePublished: string | null; dateModified: string | null; authorName: string; topic: string | null; tags: string[];
  wordCount: number;
}): Json | null {
  const o = absoluteOrigin(input.origin);
  const url = absoluteUrl(input.url);
  if (!o || !url || !input.headline.trim() || !input.datePublished) return null;
  return node({
    "@type": "BlogPosting", "@id": url, url,
    headline: clipText(input.headline, 110),
    description: clipText(input.description, 300),
    image: absoluteUrl(input.image) ? {
      "@type": "ImageObject", url: absoluteUrl(input.image),
      width: input.imageWidth || undefined, height: input.imageHeight || undefined,
    } : undefined,
    datePublished: input.datePublished,
    dateModified: input.dateModified ?? undefined,
    author: input.authorName ? { "@type": "Person", "@id": personId(o), name: input.authorName, url: `${o}/about` } : undefined,
    publisher: ref(personId(o)),
    mainEntityOfPage: url,
    articleSection: input.topic ?? undefined,
    keywords: unique(input.tags.map((tag) => tag.trim()).filter(Boolean)),
    wordCount: input.wordCount > 0 ? input.wordCount : undefined,
    inLanguage: "en-GB",
    isPartOf: ref(websiteId(o)),
  });
}

/** CreativeWork for a case study. `sameAs` is the live site, only when the owner published one. */
export function creativeWorkNode(input: {
  origin: string; url: string; name: string; description: string; image?: string; imageWidth?: number; imageHeight?: number;
  dateCreated: string | null; technologies: string[]; liveUrl: string | null;
}): Json | null {
  const o = absoluteOrigin(input.origin);
  const url = absoluteUrl(input.url);
  if (!o || !url || !input.name.trim()) return null;
  const live = absoluteUrl(input.liveUrl ?? "");
  return node({
    "@type": "CreativeWork", "@id": url, url, name: input.name,
    description: clipText(input.description, 300),
    image: absoluteUrl(input.image) ? {
      "@type": "ImageObject", url: absoluteUrl(input.image),
      width: input.imageWidth || undefined, height: input.imageHeight || undefined,
    } : undefined,
    dateCreated: input.dateCreated ?? undefined,
    keywords: unique(input.technologies.map((item) => item.trim()).filter(Boolean)),
    creator: ref(personId(o)),
    sameAs: live ? [live] : undefined,
    isPartOf: ref(websiteId(o)),
  });
}

// ---------------------------------------------------------------------------
// Services, initiatives, speaking, media
// ---------------------------------------------------------------------------

/** Service for a published service. No price and no area served (neither is published). */
export function serviceNode(input: { origin: string; slug: string; name: string; description: string; category: string }): Json | null {
  const o = absoluteOrigin(input.origin);
  if (!o || !input.name.trim() || !input.slug.trim()) return null;
  const url = `${o}/services#${input.slug}`;
  return node({
    "@type": "Service", "@id": url, url, name: input.name,
    description: clipText(input.description, 300),
    serviceType: input.category,
    provider: ref(personId(o)),
  });
}

/** Organization for a published initiative that has a name and a description. Its id is reused by its programmes. */
export function initiativeOrganizationNode(input: { origin: string; slug: string; name: string; description: string; url: string | null }): Json | null {
  const o = absoluteOrigin(input.origin);
  if (!o || !input.name.trim() || !input.description.trim() || !input.slug.trim()) return null;
  return node({
    "@type": "Organization", "@id": initiativeOrganizationId(o, input.slug), name: input.name,
    description: clipText(input.description, 300), url: absoluteUrl(input.url ?? ""),
    founder: ref(personId(o)),
  });
}

export function initiativeOrganizationId(origin: string, slug: string): string {
  return `${origin}/initiatives#${slug}`;
}

/** Course for a published programme with a name and a description. `providerId` is its initiative's Organization, when there is one. */
export function courseNode(input: { origin: string; slug: string; name: string; description: string; providerId: string | null }): Json | null {
  const o = absoluteOrigin(input.origin);
  if (!o || !input.name.trim() || !input.description.trim()) return null;
  return node({
    "@type": "Course", "@id": `${o}/initiatives#programme-${input.slug}`, name: input.name,
    description: clipText(input.description, 300),
    provider: input.providerId ? ref(input.providerId) : undefined,
  });
}

/** Event for a published speaking entry, only with a date and a location. */
export function eventNode(input: { origin: string; name: string; description: string; startDate: string | null; location: string; url: string | null }): Json | null {
  const o = absoluteOrigin(input.origin);
  if (!o || !input.name.trim() || !input.startDate || !input.location.trim()) return null;
  return node({
    "@type": "Event", name: input.name, description: clipText(input.description, 300),
    startDate: input.startDate, url: absoluteUrl(input.url ?? ""),
    location: { "@type": "Place", name: input.location },
    performer: ref(personId(o)),
    eventStatus: "https://schema.org/EventScheduled",
  });
}

/** VideoObject for a published media item, only with a YouTube video id and an upload date. */
export function videoNode(input: { name: string; description: string; videoId: string; uploadDate: string | null }): Json | null {
  if (!input.name.trim() || !input.uploadDate || !YOUTUBE_ID.test(input.videoId)) return null;
  return node({
    "@type": "VideoObject", name: input.name, description: clipText(input.description, 300),
    thumbnailUrl: `https://i.ytimg.com/vi/${input.videoId}/hqdefault.jpg`,
    uploadDate: input.uploadDate,
    embedUrl: `https://www.youtube-nocookie.com/embed/${input.videoId}`,
  });
}

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------

/** ImageObject for a gallery photo. The copyright notice needs the photo's year and the owner's name; without them it is omitted. */
export function photoNode(input: {
  origin: string; pageUrl: string; contentUrl: string; name: string; caption: string; width: number; height: number;
  creditText: string | null; ownerName: string | null; year: number | null;
}): Json | null {
  const o = absoluteOrigin(input.origin);
  const page = absoluteUrl(input.pageUrl);
  const content = absoluteUrl(input.contentUrl);
  if (!o || !page || !content || !input.name.trim()) return null;
  return node({
    "@type": "ImageObject", "@id": page, url: page, contentUrl: content, name: input.name,
    caption: input.caption,
    creator: ref(personId(o)),
    creditText: input.creditText ?? undefined,
    copyrightNotice: input.year && input.ownerName ? `© ${input.year} ${input.ownerName}` : undefined,
    width: input.width > 0 ? input.width : undefined,
    height: input.height > 0 ? input.height : undefined,
  });
}
