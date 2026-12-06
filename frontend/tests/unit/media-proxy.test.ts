import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "admin_access" ? { value: "fixture-access" } : undefined) }),
}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

import { mediaProxy } from "@/lib/media-proxy";

describe("mediaProxy origin and credentials", () => {
  const previous = { ...process.env };

  beforeEach(() => {
    process.env.BACKEND_URL = "http://private-backend.test";
    process.env.PUBLIC_BACKEND_URL = "https://public-origin.test";
    process.env.INTERNAL_AUTH_SECRET = "fixture-internal-secret";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } })));
  });

  afterEach(() => {
    process.env = { ...previous };
    vi.unstubAllGlobals();
  });

  it("sends admin media requests to BACKEND_URL only, never to PUBLIC_BACKEND_URL", async () => {
    await mediaProxy("GET", "/api/v1/admin/media?page=1");
    const [url] = vi.mocked(fetch).mock.calls[0] as [URL, RequestInit];
    expect(url.origin).toBe("http://private-backend.test");
    expect(url.pathname).toBe("/api/v1/admin/media");
    expect(url.href).not.toContain("public-origin.test");
  });

  it("sends the internal secret and the admin bearer token, and only to that origin", async () => {
    await mediaProxy("POST", "/api/v1/admin/media/7/visibility", new TextEncoder().encode("{}"), "application/json");
    const [url, init] = vi.mocked(fetch).mock.calls[0] as [URL, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Internal-Auth"]).toBe("fixture-internal-secret");
    expect(headers.Authorization).toBe("Bearer fixture-access");
    expect(url.origin).toBe("http://private-backend.test");
    expect(init.redirect).toBe("error");
  });

  it("returns null without calling the backend when there is no admin session", async () => {
    vi.resetModules();
    vi.doMock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
    const { mediaProxy: anonymous } = await import("@/lib/media-proxy");
    await expect(anonymous("GET", "/api/v1/admin/media")).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
