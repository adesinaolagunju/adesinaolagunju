import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { revalidatePath, revalidateTag } from "next/cache";
import { PUBLIC_CACHE_TAGS, revalidatePublicAfterWrite } from "@/lib/public-revalidation";

describe("public revalidation", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("ignores paths outside the publication namespaces", () => {
    revalidatePublicAfterWrite("/api/v1/admin/auth/login");
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("invalidates only fixed public paths and fixed tags after a publication write", () => {
    revalidatePublicAfterWrite("/api/v1/admin/writing/articles/12?secret=not-passed-through");
    const paths = vi.mocked(revalidatePath).mock.calls.map(([path]) => path);
    const tags = vi.mocked(revalidateTag).mock.calls.map(([tag]) => tag);
    expect(paths).toContain("/articles/[slug]");
    expect(paths).toContain("/search");
    expect(paths).not.toContain("/api/v1/admin/writing/articles/12?secret=not-passed-through");
    expect(tags).toEqual(PUBLIC_CACHE_TAGS);
    expect(console.info).toHaveBeenCalledWith("public_revalidation_requested");
  });

  it("reports failures without leaking request data", () => {
    vi.mocked(revalidatePath).mockImplementation(() => { throw new Error("fixture failure"); });
    revalidatePublicAfterWrite("/api/v1/admin/gallery/entries");
    expect(console.error).toHaveBeenCalledWith("public_revalidation_failed", expect.any(Object));
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("fixture failure");
  });
});
