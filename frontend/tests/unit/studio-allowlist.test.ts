import { describe, expect, it } from "vitest";
import { collectionPath, detailPath, isCollectionWrite } from "@/lib/studio-allowlist";

describe("studio BFF allowlist", () => {
  it("maps only declared collection resources", () => {
    expect(collectionPath("writing-articles")).toBe("/api/v1/admin/writing/articles");
    expect(collectionPath("gallery-publish")).toBe("/api/v1/admin/gallery/batch/publish");
    expect(collectionPath("../writing/articles")).toBeNull();
    expect(collectionPath("auth/login")).toBeNull();
  });

  it("maps only declared detail resources with numeric ids", () => {
    expect(detailPath("portfolio-projects", "12")).toBe("/api/v1/admin/portfolio/projects/12");
    expect(detailPath("portfolio-projects", "12/../auth")).toBeNull();
    expect(detailPath("portfolio-projects", "0")).toBeNull();
    expect(detailPath("overview", "1")).toBeNull();
  });

  it("does not treat read-only resources as writable", () => {
    expect(isCollectionWrite("overview")).toBe(false);
    expect(isCollectionWrite("audit")).toBe(true);
    expect(isCollectionWrite("missing")).toBe(false);
  });
});
