import { describe, expect, it } from "vitest";
import {
  absoluteOrigin, absoluteUrl, blogPostingNode, breadcrumbNode, clipText, collectionPageNode, courseNode, creativeWorkNode,
  eventNode, initiativeOrganizationNode, partialDate, personId, personNode, photoNode, profilePageNode, serviceNode,
  videoNode, websiteId, websiteNode, webPageNode,
} from "@/lib/structured-data";

const ORIGIN = "https://owner.example";

/** Every string, array and object in a node is non-empty, and every URL is absolute http(s). */
function assertClean(value: unknown, path = "$"): void {
  if (value === null || value === undefined) throw new Error(`null/undefined at ${path}`);
  if (typeof value === "string") {
    expect(value.trim(), path).not.toBe("");
    if (/^https?:|^\/\//.test(value) || value.startsWith("http")) expect(value, path).toMatch(/^https?:\/\//);
    return;
  }
  if (Array.isArray(value)) {
    expect(value.length, path).toBeGreaterThan(0);
    value.forEach((item, index) => assertClean(item, `${path}[${index}]`));
    return;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    expect(entries.length, path).toBeGreaterThan(0);
    for (const [key, item] of entries) assertClean(item, `${path}.${key}`);
  }
}

const person = {
  origin: ORIGIN, name: "Fixture author", headline: "Fixture headline", description: "Fixture biography.",
  image: "https://res.cloudinary.com/x/image/upload/a.jpg", sameAs: ["https://example.org/a", "not a url", "https://example.org/a"],
  skills: ["Python", "SQL", "python"], topics: ["Essays", "Python"], education: ["Fixture school", "Fixture school"],
  credentials: [{ name: "Verified cert", issuer: "Issuer", url: "https://example.org/verify" }, { name: "No url", issuer: null, url: null }],
  experience: [{ organization: "Current org", current: true }, { organization: "Past org", current: false },
    { organization: null, current: true }, { organization: "Current org", current: true }],
  location: "Fixture City", email: "owner@example.org",
};

describe("origins and URLs", () => {
  it("accepts a bare http(s) origin and nothing else", () => {
    expect(absoluteOrigin("https://owner.example/")).toBe("https://owner.example");
    expect(absoluteOrigin("https://owner.example/path")).toBeNull();
    expect(absoluteOrigin("https://owner.example/?q=1")).toBeNull();
    expect(absoluteOrigin("javascript:alert(1)")).toBeNull();
    expect(absoluteOrigin("")).toBeNull();
  });

  it("returns absolute http(s) URLs only", () => {
    expect(absoluteUrl("/about", ORIGIN)).toBe("https://owner.example/about");
    expect(absoluteUrl("javascript:alert(1)")).toBeUndefined();
    expect(absoluteUrl("  ")).toBeUndefined();
    expect(absoluteUrl(undefined)).toBeUndefined();
  });

  it("clips at a word boundary without an ellipsis", () => {
    expect(clipText("short text", 160)).toBe("short text");
    const clipped = clipText("word ".repeat(60), 110);
    expect(clipped.length).toBeLessThanOrEqual(110);
    expect(clipped.endsWith(" ")).toBe(false);
  });

  it("builds dates only at the precision the owner gave", () => {
    expect(partialDate("year", 2021, null, null)).toBe("2021");
    expect(partialDate("month", 2021, 3, null)).toBe("2021-03");
    expect(partialDate("day", 2021, 3, 9)).toBe("2021-03-09");
    expect(partialDate("day", 2021, 3, null)).toBeNull();
    expect(partialDate("year", null, null, null)).toBeNull();
  });
});

describe("website", () => {
  it("has a stable @id, the site search and the owner as publisher", () => {
    const node = websiteNode(ORIGIN, "Fixture author") as Record<string, unknown>;
    expect(node["@id"]).toBe(websiteId(ORIGIN));
    expect(node.publisher).toEqual({ "@id": personId(ORIGIN) });
    expect(JSON.stringify(node)).toContain("https://owner.example/search?q={search_term_string}");
    assertClean(node);
  });

  it("is omitted without a name or a valid origin", () => {
    expect(websiteNode(ORIGIN, "  ")).toBeNull();
    expect(websiteNode("not-an-origin", "Fixture author")).toBeNull();
  });
});

describe("person and profile", () => {
  it("builds the person from published data: deduplicated, capped, verified credentials, current roles only", () => {
    const node = personNode(person) as Record<string, unknown>;
    expect(node["@id"]).toBe(personId(ORIGIN));
    expect(node.sameAs).toEqual(["https://example.org/a"]);
    expect(node.knowsAbout).toEqual(["Python", "SQL", "python", "Essays"].filter((item, index, all) => all.indexOf(item) === index));
    expect(node.alumniOf).toEqual([{ "@type": "EducationalOrganization", name: "Fixture school" }]);
    expect(node.worksFor).toEqual([{ "@type": "Organization", name: "Current org" }]);
    expect(node.hasCredential).toEqual([
      { "@type": "EducationalOccupationalCredential", name: "Verified cert", recognizedBy: { "@type": "Organization", name: "Issuer" }, url: "https://example.org/verify" },
      { "@type": "EducationalOccupationalCredential", name: "No url" },
    ]);
    expect(node.homeLocation).toEqual({ "@type": "Place", name: "Fixture City" });
    expect(node.email).toBe("owner@example.org");
    assertClean(node);
  });

  it("caps knowsAbout at 30 and omits every property with no data", () => {
    const many = Array.from({ length: 40 }, (_, i) => `Skill ${i}`);
    const node = personNode({ ...person, skills: many, topics: [], sameAs: [], credentials: [], experience: [], education: [],
      location: "", email: "", image: undefined, description: "" }) as Record<string, unknown>;
    expect((node.knowsAbout as string[]).length).toBe(30);
    for (const key of ["sameAs", "alumniOf", "hasCredential", "worksFor", "homeLocation", "email", "image", "description"]) {
      expect(node, key).not.toHaveProperty(key);
    }
  });

  it("never includes an unverified credential, because only the verified list is passed in", () => {
    const node = personNode({ ...person, credentials: [] }) as Record<string, unknown>;
    expect(node).not.toHaveProperty("hasCredential");
  });

  it("the profile page embeds the person and is omitted without one", () => {
    const profile = profilePageNode(ORIGIN, personNode(person), "2026-01-01T00:00:00Z") as Record<string, unknown>;
    expect(profile["@type"]).toBe("ProfilePage");
    expect((profile.mainEntity as Record<string, unknown>)["@type"]).toBe("Person");
    expect(profile.dateModified).toBe("2026-01-01T00:00:00Z");
    expect(profilePageNode(ORIGIN, null, null)).toBeNull();
    assertClean(profile);
  });
});

describe("writing and work", () => {
  const article = {
    origin: ORIGIN, url: "https://owner.example/insights/a", headline: "A".repeat(150), description: "Excerpt text.",
    datePublished: "2026-01-01T10:00:00Z", dateModified: "2026-02-01T10:00:00Z", authorName: "Fixture author",
    topic: "Essays", tags: ["x", "x", ""], wordCount: 1200, image: "https://res.cloudinary.com/x/image/upload/c.jpg",
    imageWidth: 1200, imageHeight: 630,
  };

  it("builds a BlogPosting with a clipped headline, the owner as author and publisher, and tags deduplicated", () => {
    const node = blogPostingNode(article) as Record<string, unknown>;
    expect((node.headline as string).length).toBeLessThanOrEqual(110);
    expect(node.author).toEqual({ "@type": "Person", "@id": personId(ORIGIN), name: "Fixture author", url: "https://owner.example/about" });
    expect(node.publisher).toEqual({ "@id": personId(ORIGIN) });
    expect(node.keywords).toEqual(["x"]);
    expect(node.articleSection).toBe("Essays");
    expect(node.wordCount).toBe(1200);
    assertClean(node);
  });

  it("is omitted without a publish date or a canonical URL", () => {
    expect(blogPostingNode({ ...article, datePublished: null })).toBeNull();
    expect(blogPostingNode({ ...article, url: "relative" })).toBeNull();
  });

  it("omits the topic, tags and word count when they are empty", () => {
    const node = blogPostingNode({ ...article, topic: null, tags: [], wordCount: 0, image: undefined }) as Record<string, unknown>;
    expect(node).not.toHaveProperty("articleSection");
    expect(node).not.toHaveProperty("keywords");
    expect(node).not.toHaveProperty("wordCount");
    expect(node).not.toHaveProperty("image");
  });

  it("builds a CreativeWork for a case study; the live site is sameAs only when given", () => {
    const base = { origin: ORIGIN, url: "https://owner.example/work/p", name: "Project", description: "Summary.",
      dateCreated: "2024-05", technologies: ["React", "React"], image: undefined, imageWidth: 0, imageHeight: 0 };
    const withLive = creativeWorkNode({ ...base, liveUrl: "https://project.example" }) as Record<string, unknown>;
    expect(withLive.sameAs).toEqual(["https://project.example/"]);
    expect(withLive.keywords).toEqual(["React"]);
    expect(withLive.creator).toEqual({ "@id": personId(ORIGIN) });
    expect(withLive["@type"]).toBe("CreativeWork");
    const withoutLive = creativeWorkNode({ ...base, liveUrl: null }) as Record<string, unknown>;
    expect(withoutLive).not.toHaveProperty("sameAs");
    assertClean(withLive);
  });
});

describe("lists, services and initiatives", () => {
  it("builds a CollectionPage with at most 100 numbered items and drops items with no URL or name", () => {
    const items = Array.from({ length: 120 }, (_, i) => ({ url: `${ORIGIN}/work/p${i}`, name: `Project ${i}` }));
    const node = collectionPageNode({ origin: ORIGIN, path: "/work", name: "Work", description: "Case studies.",
      items: [...items, { url: "", name: "no url" }, { url: `${ORIGIN}/x`, name: " " }] }) as Record<string, unknown>;
    const list = (node.mainEntity as { itemListElement: { position: number }[] }).itemListElement;
    expect(list).toHaveLength(100);
    expect(list[99].position).toBe(100);
    assertClean(node);
    const empty = collectionPageNode({ origin: ORIGIN, path: "/gallery", name: "Gallery", description: "x", items: [] }) as Record<string, unknown>;
    expect(empty).not.toHaveProperty("mainEntity");
  });

  it("builds a Service with no price or area served", () => {
    const node = serviceNode({ origin: ORIGIN, slug: "web", name: "Web build", description: "Sites.", category: "Web" }) as Record<string, unknown>;
    expect(node.url).toBe("https://owner.example/services#web");
    expect(node).not.toHaveProperty("offers");
    expect(node).not.toHaveProperty("areaServed");
    expect(serviceNode({ origin: ORIGIN, slug: "web", name: " ", description: "x", category: "" })).toBeNull();
  });

  it("builds an Organization only with a name and a description, and a Course that points at it", () => {
    expect(initiativeOrganizationNode({ origin: ORIGIN, slug: "lab", name: "Lab", description: "", url: null })).toBeNull();
    const org = initiativeOrganizationNode({ origin: ORIGIN, slug: "lab", name: "Lab", description: "Work.", url: "https://lab.example" }) as Record<string, unknown>;
    expect(org["@id"]).toBe("https://owner.example/initiatives#lab");
    expect(org.founder).toEqual({ "@id": personId(ORIGIN) });
    const course = courseNode({ origin: ORIGIN, slug: "c", name: "Course", description: "Teaching.", providerId: "https://owner.example/initiatives#lab" }) as Record<string, unknown>;
    expect(course.provider).toEqual({ "@id": "https://owner.example/initiatives#lab" });
    const orphan = courseNode({ origin: ORIGIN, slug: "c", name: "Course", description: "Teaching.", providerId: null }) as Record<string, unknown>;
    expect(orphan).not.toHaveProperty("provider");
  });

  it("builds an Event only with a date and a location", () => {
    expect(eventNode({ origin: ORIGIN, name: "Talk", description: "", startDate: null, location: "City", url: null })).toBeNull();
    expect(eventNode({ origin: ORIGIN, name: "Talk", description: "", startDate: "2026-05-01", location: "", url: null })).toBeNull();
    const event = eventNode({ origin: ORIGIN, name: "Talk", description: "", startDate: "2026-05-01", location: "City", url: null }) as Record<string, unknown>;
    expect(event.location).toEqual({ "@type": "Place", name: "City" });
    expect(event.eventStatus).toBe("https://schema.org/EventScheduled");
    expect(event).not.toHaveProperty("url");
  });

  it("builds a VideoObject only with a valid YouTube id and an upload date, on youtube-nocookie", () => {
    expect(videoNode({ name: "Clip", description: "", videoId: "", uploadDate: "2026-01-01" })).toBeNull();
    expect(videoNode({ name: "Clip", description: "", videoId: "short", uploadDate: "2026-01-01" })).toBeNull();
    expect(videoNode({ name: "Clip", description: "", videoId: "abcdefghijk", uploadDate: null })).toBeNull();
    const video = videoNode({ name: "Clip", description: "", videoId: "abcdefghijk", uploadDate: "2026-01-01" }) as Record<string, unknown>;
    expect(video.embedUrl).toBe("https://www.youtube-nocookie.com/embed/abcdefghijk");
    expect(video.thumbnailUrl).toBe("https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg");
  });
});

describe("gallery and experience", () => {
  const photo = { origin: ORIGIN, pageUrl: "https://owner.example/gallery/p", contentUrl: "https://res.cloudinary.com/x/p.jpg",
    name: "Photo", caption: "A caption.", width: 0, height: 0, creditText: null, ownerName: "Fixture author", year: 2024 };

  it("builds an ImageObject with the copyright year and the owner as creator", () => {
    const node = photoNode(photo) as Record<string, unknown>;
    expect(node.copyrightNotice).toBe("© 2024 Fixture author");
    expect(node.creator).toEqual({ "@id": personId(ORIGIN) });
    expect(node).not.toHaveProperty("creditText");
    expect(node).not.toHaveProperty("width");
    assertClean(node);
  });

  it("omits the copyright notice without a year or an owner name, and the credit when none is published", () => {
    const node = photoNode({ ...photo, year: null }) as Record<string, unknown>;
    expect(node).not.toHaveProperty("copyrightNotice");
    expect(photoNode({ ...photo, ownerName: null })).not.toHaveProperty("copyrightNotice");
    expect(photoNode({ ...photo, contentUrl: "" })).toBeNull();
  });

  it("builds a WebPage for /experience that is about the owner", () => {
    const node = webPageNode({ origin: ORIGIN, path: "/experience", name: "Experience", description: "Roles." }) as Record<string, unknown>;
    expect(node.about).toEqual({ "@id": personId(ORIGIN) });
    expect(node.url).toBe("https://owner.example/experience");
  });

  it("builds breadcrumbs with absolute URLs and drops incomplete items", () => {
    const node = breadcrumbNode([{ name: "Home", url: `${ORIGIN}/` }, { name: "", url: `${ORIGIN}/x` }, { name: "Work", url: `${ORIGIN}/work` }, { name: "No url", url: "relative" }]) as Record<string, unknown>;
    expect((node.itemListElement as unknown[]).length).toBe(2);
    expect(node.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://owner.example/" },
      { "@type": "ListItem", position: 2, name: "Work", item: "https://owner.example/work" },
    ]);
    expect(breadcrumbNode([])).toBeNull();
  });
});
