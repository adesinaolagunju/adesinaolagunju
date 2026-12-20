import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notFoundMock = vi.hoisted(() => vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }));
vi.mock("next/navigation", () => ({ notFound: notFoundMock }));

import { fetchPublic, fetchPublicPdf, optionalPublic, pdfFilename, requirePublic, UpstreamUnavailableError } from "@/lib/public-fetch";

const isItem = (value: unknown): value is { title: string } =>
  typeof value === "object" && value !== null && "title" in value;

function respond(status: number, body: unknown = {}, contentType = "application/json") {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status, headers: { "content-type": contentType },
  });
}

describe("fetchPublic classification", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns ok with the data for a 200 with a valid payload", async () => {
    fetchSpy.mockResolvedValue(respond(200, { title: "Fixture" }));
    await expect(fetchPublic("/api/v1/public/x", isItem)).resolves.toEqual({ ok: true, data: { title: "Fixture" } });
  });

  it("returns notFound for a 404, and for 400 and 410 (no such public item)", async () => {
    for (const status of [400, 404, 410]) {
      fetchSpy.mockResolvedValueOnce(respond(status, { detail: "x" }));
      await expect(fetchPublic("/api/v1/public/x", isItem)).resolves.toEqual({ ok: false, notFound: true });
    }
  });

  it.each([500, 502, 503, 504, 429, 403])("throws UpstreamUnavailableError for HTTP %i, carrying the status", async (status) => {
    fetchSpy.mockResolvedValue(respond(status, { detail: "x" }));
    const error = await fetchPublic("/api/v1/public/x", isItem).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(UpstreamUnavailableError);
    expect((error as UpstreamUnavailableError).status).toBe(status);
  });

  it("throws UpstreamUnavailableError on a network error or timeout (never a 404)", async () => {
    fetchSpy.mockRejectedValue(new TypeError("fetch failed"));
    await expect(fetchPublic("/api/v1/public/x", isItem)).rejects.toBeInstanceOf(UpstreamUnavailableError);
    fetchSpy.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    await expect(fetchPublic("/api/v1/public/x", isItem)).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("throws UpstreamUnavailableError when a 200 body is not JSON or fails validation", async () => {
    fetchSpy.mockResolvedValueOnce(respond(200, "<html>", "text/html"));
    await expect(fetchPublic("/api/v1/public/x", isItem)).rejects.toBeInstanceOf(UpstreamUnavailableError);
    fetchSpy.mockResolvedValueOnce(respond(200, { unexpected: true }));
    await expect(fetchPublic("/api/v1/public/x", isItem)).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("uses the default fetch cache inside cached reads, and no-store only for dynamic reads", async () => {
    fetchSpy.mockImplementation(async () => respond(200, { title: "a" }));
    await fetchPublic("/api/v1/public/x", isItem);
    expect(fetchSpy.mock.calls[0][1]).not.toHaveProperty("cache");
    await fetchPublic("/api/v1/public/x", isItem, { dynamic: true });
    expect(fetchSpy.mock.calls[1][1]).toMatchObject({ cache: "no-store", redirect: "error" });
  });
});

describe("fetchPublicPdf", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it("returns the bytes for a PDF and notFound for anything else that is 200", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(respond(200, "%PDF-1.4", "application/pdf"));
    const ok = await fetchPublicPdf("/api/v1/public/resume/x/pdf");
    expect(ok.ok).toBe(true);
    vi.mocked(fetch).mockResolvedValueOnce(respond(200, "<html>", "text/html"));
    await expect(fetchPublicPdf("/api/v1/public/resume/x/pdf")).resolves.toEqual({ ok: false, notFound: true });
  });

  it("keeps the backend's file name only when it is a plain name (phase R11 part 3)", () => {
    expect(pdfFilename('inline; filename="Ada-Example-Resume.pdf"')).toBe("Ada-Example-Resume.pdf");
    expect(pdfFilename('inline; filename="../evil.pdf"')).toBe("Resume.pdf");
    expect(pdfFilename('inline; filename="a\"; x=.pdf"')).toBe("Resume.pdf");
    expect(pdfFilename(null)).toBe("Resume.pdf");
  });

  it("throws for 5xx and network errors", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(respond(503, {}));
    await expect(fetchPublicPdf("/x")).rejects.toBeInstanceOf(UpstreamUnavailableError);
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(fetchPublicPdf("/x")).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });
});

describe("requirePublic and optionalPublic", () => {
  it("requirePublic returns the data, and calls notFound for a backend 404", () => {
    expect(requirePublic({ ok: true, data: 1 })).toBe(1);
    expect(() => requirePublic({ ok: false, notFound: true })).toThrow("NEXT_NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });

  it("optionalPublic returns null for notFound and the data otherwise", () => {
    expect(optionalPublic({ ok: true, data: "x" })).toBe("x");
    expect(optionalPublic({ ok: false, notFound: true })).toBeNull();
  });
});

describe("readPublicOrUnavailable", () => {
  it("returns the data for an ok read and notFound for a 404", async () => {
    const { readPublicOrUnavailable } = await import("@/lib/public-fetch");
    await expect(readPublicOrUnavailable(Promise.resolve({ ok: true, data: 1 }))).resolves.toEqual({ ok: true, data: 1 });
    await expect(readPublicOrUnavailable(Promise.resolve({ ok: false, notFound: true }))).resolves.toEqual({ ok: false, notFound: true });
  });

  it("returns unavailable for any failed read, including sanitised production errors, and logs only a fixed message", async () => {
    const { readPublicOrUnavailable } = await import("@/lib/public-fetch");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    // Production delivers cache-fill failures to the render as a generic Error, so the class is not checked.
    const sanitised = Object.assign(new Error("An error occurred in the Server Components render."), { digest: "123" });
    await expect(readPublicOrUnavailable(Promise.reject(sanitised))).resolves.toEqual({ ok: false, unavailable: true });
    expect(logged).toHaveBeenCalledWith("public_read_unavailable");
    expect(JSON.stringify(logged.mock.calls)).not.toContain("digest");
    logged.mockRestore();
  });
});
