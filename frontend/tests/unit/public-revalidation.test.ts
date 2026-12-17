import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from "next/cache";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { revalidatePublicAfterWrite, tagsForWrite } from "@/lib/public-revalidation";

describe("public revalidation", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("maps profile, settings, social links and media writes to the whole public site", () => {
    for (const path of [
      "/api/v1/admin/profiles/3", "/api/v1/admin/profiles/3/settings", "/api/v1/admin/profiles/3/publish-together",
      "/api/v1/admin/social-links/9", "/api/v1/admin/media/4", "/api/v1/admin/media/4/visibility", "/api/v1/admin/media",
    ]) expect(tagsForWrite(path)).toEqual([PUBLIC_TAGS.all]);
  });

  it("expires only the collection (and discovery where records are listed) for content writes", () => {
    expect(tagsForWrite("/api/v1/admin/writing/articles/12")).toEqual([PUBLIC_TAGS.articles, PUBLIC_TAGS.topics, PUBLIC_TAGS.discovery]);
    expect(tagsForWrite("/api/v1/admin/gallery/albums/3")).toEqual([PUBLIC_TAGS.gallery, PUBLIC_TAGS.albums, PUBLIC_TAGS.discovery]);
    expect(tagsForWrite("/api/v1/admin/gallery/entries/2")).toEqual([PUBLIC_TAGS.gallery, PUBLIC_TAGS.albums, PUBLIC_TAGS.discovery]);
    expect(tagsForWrite("/api/v1/admin/portfolio/projects/1")).toEqual([PUBLIC_TAGS.portfolio, PUBLIC_TAGS.discovery]);
    expect(tagsForWrite("/api/v1/admin/career/experiences/1")).toEqual([PUBLIC_TAGS.career]);
    expect(tagsForWrite("/api/v1/admin/professional/teaching/1")).toEqual([PUBLIC_TAGS.professional]);
    expect(tagsForWrite("/api/v1/admin/editorial/services/1")).toEqual([PUBLIC_TAGS.editorial]);
    // A new enquiry type changes the contact form, which reads it from the site data.
    expect(tagsForWrite("/api/v1/admin/editorial/enquiry-types")).toEqual([PUBLIC_TAGS.site, PUBLIC_TAGS.editorial]);
  });

  it("does not expire anything for owner-only data, and expires everything for unknown writes", () => {
    expect(tagsForWrite("/api/v1/admin/contact/messages/1")).toEqual([]);
    expect(tagsForWrite("/api/v1/admin/analytics/summary")).toEqual([]);
    expect(tagsForWrite("/api/v1/admin/something-new/1")).toEqual([PUBLIC_TAGS.all]);
  });

  it("calls revalidateTag with expire 0 and only fixed tags, never the request path", () => {
    revalidatePublicAfterWrite("/api/v1/admin/writing/articles/12?secret=not-passed-through");
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      [PUBLIC_TAGS.articles, { expire: 0 }],
      [PUBLIC_TAGS.topics, { expire: 0 }],
      [PUBLIC_TAGS.discovery, { expire: 0 }],
    ]);
    expect(JSON.stringify(vi.mocked(revalidateTag).mock.calls)).not.toContain("secret");
    expect(console.info).toHaveBeenCalledWith("public_revalidation_requested", { tags: 3 });
  });

  it("does nothing for owner-only writes", () => {
    revalidatePublicAfterWrite("/api/v1/admin/audit/export");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("reports failures without leaking request data", () => {
    vi.mocked(revalidateTag).mockImplementation(() => { throw new Error("fixture failure"); });
    revalidatePublicAfterWrite("/api/v1/admin/gallery/entries");
    expect(console.error).toHaveBeenCalledWith("public_revalidation_failed", { failedTags: 3 });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("fixture failure");
  });
});
