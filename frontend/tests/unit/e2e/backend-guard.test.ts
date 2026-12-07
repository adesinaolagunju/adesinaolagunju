import { describe, expect, it } from "vitest";
import { assertLocalBackends, isLocalUrl } from "@/tests/e2e/backend-guard.mjs";
import { FIXTURE_ENV } from "@/tests/e2e/fixture-env.mjs";

describe("isLocalUrl", () => {
  it("accepts localhost, 127.0.0.1 and ::1 over http or https, with or without a port", () => {
    for (const url of ["http://127.0.0.1:14201", "http://localhost:8001", "https://127.0.0.1", "http://[::1]:9"]) {
      expect(isLocalUrl(url), url).toBe(true);
    }
  });

  it("refuses deployed hosts, lookalike hosts, other schemes and garbage", () => {
    for (const url of [
      "https://api.example.com", "https://127.0.0.1.example.com", "https://localhost.example.com",
      "https://user:pass@api.example.com", "ftp://127.0.0.1", "", "not a url", "//127.0.0.1",
    ]) {
      expect(isLocalUrl(url), url).toBe(false);
    }
  });
});

describe("assertLocalBackends", () => {
  it("passes for the fixture environment", () => {
    expect(() => assertLocalBackends(FIXTURE_ENV)).not.toThrow();
  });

  it("names each variable that points away from this machine, and the fix", () => {
    const env = { BACKEND_URL: "https://api.example.com", PUBLIC_BACKEND_URL: "http://127.0.0.1:14201" };
    expect(() => assertLocalBackends(env)).toThrow(/BACKEND_URL must be a localhost/);
    expect(() => assertLocalBackends(env)).toThrow(/npm run build:e2e/);
    expect(() => assertLocalBackends({ ...env, BACKEND_URL: "http://127.0.0.1:1", PUBLIC_BACKEND_URL: "https://x.example" }))
      .toThrow(/PUBLIC_BACKEND_URL/);
  });

  it("treats a missing variable as not local", () => {
    expect(() => assertLocalBackends({ BACKEND_URL: "http://127.0.0.1:1" })).toThrow(/PUBLIC_BACKEND_URL/);
  });
});
