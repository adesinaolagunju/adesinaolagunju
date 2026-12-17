import { afterEach, describe, expect, it, vi } from "vitest";
import { studioRequest } from "@/lib/studio-client";

/**
 * Each CSRF token fetch replaces the cookie, so two writes in flight at once used to invalidate each other (the
 * Appearance screen's live preview and "Publish theme" hit this). Writes must run token -> request, one at a time.
 */
describe("studio write queue", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("never fetches a second CSRF token before the first write has been sent", async () => {
    const calls: string[] = [];
    let token = 0;
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      if (input === "/api/admin/csrf") {
        token += 1;
        calls.push(`csrf-${token}`);
        await new Promise((resolve) => setTimeout(resolve, 5));
        return new Response(JSON.stringify({ token: String(token) }), { status: 200 });
      }
      calls.push(`${init?.method} ${input} with ${(init?.headers as Record<string, string>)["X-CSRF-Token"]}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }));
    await Promise.all([
      studioRequest("/api/studio/theme-preview", "POST", {}),
      studioRequest("/api/studio/theme", "POST", {}),
      studioRequest("/api/studio/profiles", "GET"),
    ]);
    const writes = calls.filter((call) => !call.startsWith("GET") && !call.includes("profiles"));
    expect(writes).toEqual([
      "csrf-1", "POST /api/studio/theme-preview with 1",
      "csrf-2", "POST /api/studio/theme with 2",
    ]);
  });

  it("keeps going after a failed write", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string) => input === "/api/admin/csrf"
      ? new Response(JSON.stringify({ token: "t" }), { status: 200 })
      : new Response(JSON.stringify({ error: "nope" }), { status: 400 })));
    await expect(studioRequest("/api/studio/theme", "POST", {})).rejects.toThrow();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ token: "t", ok: true }), { status: 200 })));
    await expect(studioRequest("/api/studio/theme", "POST", {})).resolves.toBeTruthy();
  });
});
