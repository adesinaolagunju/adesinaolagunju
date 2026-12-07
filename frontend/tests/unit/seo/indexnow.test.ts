import { afterEach, describe, expect, it, vi } from "vitest";
import { indexNowKey, indexNowTarget, productionOrigin, submitIndexNow, urlsForWrite } from "@/lib/indexnow";
import { isPreviewDeployment } from "@/lib/deployment";

const PROD = { NEXT_PUBLIC_SITE_URL: "https://owner.example", INDEXNOW_KEY: "abcdef0123456789" };
const ORIGIN = "https://owner.example";

afterEach(() => { vi.restoreAllMocks(); });

describe("configuration", () => {
  it("accepts a key of 8 to 128 letters, digits and hyphens only", () => {
    expect(indexNowKey({ INDEXNOW_KEY: "abcdefgh" })).toBe("abcdefgh");
    expect(indexNowKey({ INDEXNOW_KEY: "abc" })).toBeNull();
    expect(indexNowKey({ INDEXNOW_KEY: "abc_def_gh" })).toBeNull();
    expect(indexNowKey({ INDEXNOW_KEY: "a".repeat(129) })).toBeNull();
    expect(indexNowKey({})).toBeNull();
  });

  it("is the production origin only: https, not this machine, no path", () => {
    expect(productionOrigin(PROD)).toBe(ORIGIN);
    expect(productionOrigin({ NEXT_PUBLIC_SITE_URL: "http://owner.example" })).toBeNull();
    expect(productionOrigin({ NEXT_PUBLIC_SITE_URL: "https://127.0.0.1:14200" })).toBeNull();
    expect(productionOrigin({ NEXT_PUBLIC_SITE_URL: "https://localhost" })).toBeNull();
    expect(productionOrigin({ NEXT_PUBLIC_SITE_URL: "https://owner.example/path" })).toBeNull();
    expect(productionOrigin({})).toBeNull();
  });

  it("is never a target for a preview, a missing key, or a local origin (the fixture)", () => {
    expect(indexNowTarget(PROD)).toEqual({ origin: ORIGIN, key: "abcdef0123456789" });
    expect(indexNowTarget({ ...PROD, PREVIEW_NOINDEX: "1" })).toBeNull();
    expect(indexNowTarget({ ...PROD, VERCEL_ENV: "preview" })).toBeNull();
    expect(indexNowTarget({ ...PROD, INDEXNOW_KEY: "" })).toBeNull();
    expect(indexNowTarget({ ...PROD, NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:14200", INDEXNOW_KEY: "abcdef0123456789" })).toBeNull();
    expect(isPreviewDeployment({ PREVIEW_NOINDEX: "off" })).toBe(false);
    expect(isPreviewDeployment({ PREVIEW_NOINDEX: "TRUE" })).toBe(true);
  });
});

describe("which URLs a write changes", () => {
  it("an article write sends the article, its list page, the topic and the home page", () => {
    const urls = urlsForWrite("/api/v1/admin/writing/articles/7/publish", { slug: "new-essay", topic: { slug: "essays" } }, ORIGIN);
    expect(urls).toEqual([`${ORIGIN}/insights/new-essay`, `${ORIGIN}/insights`, `${ORIGIN}/topics/essays`, `${ORIGIN}/`]);
  });

  it("a case study, a photo and an album each send their own page and list", () => {
    expect(urlsForWrite("/api/v1/admin/portfolio/projects/3", { slug: "app" }, ORIGIN)).toEqual([`${ORIGIN}/work/app`, `${ORIGIN}/work`, `${ORIGIN}/`]);
    expect(urlsForWrite("/api/v1/admin/gallery/entries/4", { slug: "sunset", album: { slug: "trip" } }, ORIGIN))
      .toEqual([`${ORIGIN}/gallery/sunset`, `${ORIGIN}/gallery`, `${ORIGIN}/gallery/albums/trip`, `${ORIGIN}/`]);
  });

  it("a profile, setting or media write sends the main pages, never more than 50", () => {
    const urls = urlsForWrite("/api/v1/admin/profiles/1", {}, ORIGIN);
    expect(urls).toContain(`${ORIGIN}/about`);
    expect(urls.length).toBeLessThanOrEqual(50);
  });

  it("writes with no public output send nothing", () => {
    expect(urlsForWrite("/api/v1/admin/contact/messages/2", { slug: "x" }, ORIGIN)).toEqual([]);
    expect(urlsForWrite("/api/v1/admin/analytics/summary", {}, ORIGIN)).toEqual([]);
  });

  it("ignores slugs that are not safe path segments", () => {
    const urls = urlsForWrite("/api/v1/admin/writing/articles/7", { slug: "../../admin" }, ORIGIN);
    expect(urls.join(" ")).not.toContain("admin");
  });
});

describe("submission", () => {
  it("posts the host, key, key location and the URL list, and logs the status only", async () => {
    const fetchMock = vi.fn(async () => ({ status: 200 }) as Response);
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const status = await submitIndexNow({ origin: ORIGIN, key: "abcdef0123456789" }, [`${ORIGIN}/insights/x`, "https://other.example/y"], fetchMock as unknown as typeof fetch);
    expect(status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.indexnow.org/indexnow");
    expect(JSON.parse(String(init.body))).toEqual({
      host: "owner.example", key: "abcdef0123456789", keyLocation: `${ORIGIN}/indexnow-key.txt`, urlList: [`${ORIGIN}/insights/x`],
    });
    expect(info).toHaveBeenCalledWith("indexnow_submitted", { status: 200, urls: 1 });
  });

  it("never throws: a network failure is logged without details and returns null", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const status = await submitIndexNow({ origin: ORIGIN, key: "abcdef0123456789" }, [`${ORIGIN}/`],
      (async () => { throw new Error("secret detail"); }) as unknown as typeof fetch);
    expect(status).toBeNull();
    expect(error).toHaveBeenCalledWith("indexnow_failed");
    expect(JSON.stringify(error.mock.calls)).not.toContain("secret detail");
  });

  it("sends nothing when no URL belongs to the origin", async () => {
    const fetchMock = vi.fn();
    expect(await submitIndexNow({ origin: ORIGIN, key: "abcdef0123456789" }, ["https://other.example/"], fetchMock as unknown as typeof fetch)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
