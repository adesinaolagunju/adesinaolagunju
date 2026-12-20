import { describe, expect, it } from "vitest";
import { deployProblems, deploymentKind } from "@/scripts/check-deploy-env.mjs";
import { isPreviewDeployment } from "@/lib/deployment";
import { indexNowTarget } from "@/lib/indexnow";
import { SITE_WIDE_PATHS } from "@/lib/indexnow";

const PRODUCTION = {
  VERCEL_ENV: "production", BACKEND_URL: "https://api.example.org", PUBLIC_BACKEND_URL: "https://api.example.org",
  SITE_PROFILE_SLUG: "owner", NEXT_PUBLIC_SITE_URL: "https://owner.example.org", INDEXNOW_KEY: "abcdef0123456789",
};

describe("deployProblems (vercel.json runs this before a production build)", () => {
  it("passes a clean production environment", () => {
    expect(deployProblems(PRODUCTION).problems).toEqual([]);
    expect(deployProblems(PRODUCTION).warnings).toEqual([]);
  });

  it("fails a production build with SKIP_BACKEND_WAIT, PREVIEW_NOINDEX, a local backend or plain http", () => {
    expect(deployProblems({ ...PRODUCTION, SKIP_BACKEND_WAIT: "1" }).problems.join(" ")).toMatch(/SKIP_BACKEND_WAIT/);
    expect(deployProblems({ ...PRODUCTION, PREVIEW_NOINDEX: "1" }).problems.join(" ")).toMatch(/PREVIEW_NOINDEX/);
    expect(deployProblems({ ...PRODUCTION, BACKEND_URL: "http://127.0.0.1:8001" }).problems.join(" ")).toMatch(/must be https|this machine/);
    expect(deployProblems({ ...PRODUCTION, PUBLIC_BACKEND_URL: "https://localhost:8001" }).problems.join(" ")).toMatch(/this machine/);
    expect(deployProblems({ ...PRODUCTION, BACKEND_URL: "not a url" }).problems.join(" ")).toMatch(/not a URL/);
  });

  it("fails when the backend is missing in production; the profile slug is optional (R11) but must be valid", () => {
    expect(deployProblems({ ...PRODUCTION, BACKEND_URL: "" }).problems.join(" ")).toMatch(/BACKEND_URL is not set/);
    expect(deployProblems({ ...PRODUCTION, SITE_PROFILE_SLUG: "" }).problems).toEqual([]);
    expect(deployProblems({ ...PRODUCTION, SITE_PROFILE_SLUG: "no spaces/please" }).problems.join(" ")).toMatch(/SITE_PROFILE_SLUG is not a valid/);
  });

  it("only warns when IndexNow is unset", () => {
    const result = deployProblems({ ...PRODUCTION, INDEXNOW_KEY: "" });
    expect(result.problems).toEqual([]);
    expect(result.warnings.join(" ")).toMatch(/IndexNow/);
  });

  it("never fails a preview (previews are noindex by design); it only warns when the flag is missing", () => {
    const preview = { VERCEL_ENV: "preview", BACKEND_URL: "http://127.0.0.1:8001", SKIP_BACKEND_WAIT: "1" };
    expect(deployProblems(preview).problems).toEqual([]);
    expect(deployProblems(preview).warnings.join(" ")).toMatch(/PREVIEW_NOINDEX/);
    expect(deployProblems({ ...preview, PREVIEW_NOINDEX: "1" }).warnings).toEqual([]);
  });

  it("a local build (no VERCEL_ENV) is not checked", () => {
    expect(deploymentKind({})).toBe("local");
    expect(deployProblems({ BACKEND_URL: "http://127.0.0.1:14201", SKIP_BACKEND_WAIT: "1" }).problems).toEqual([]);
  });
});

describe("previews stay noindex and never notify the engines", () => {
  it("a Vercel preview is a preview deployment, with or without the flag", () => {
    expect(isPreviewDeployment({ VERCEL_ENV: "preview" })).toBe(true);
    expect(isPreviewDeployment({ VERCEL_ENV: "production" })).toBe(false);
    expect(isPreviewDeployment({ VERCEL_ENV: "production", PREVIEW_NOINDEX: "1" })).toBe(true);
  });

  it("IndexNow has no target on a preview, even with a valid key and a production-looking origin", () => {
    expect(indexNowTarget({ VERCEL_ENV: "preview", INDEXNOW_KEY: "abcdef0123456789", NEXT_PUBLIC_SITE_URL: "https://owner.example.org" })).toBeNull();
    expect(indexNowTarget({ VERCEL_ENV: "production", INDEXNOW_KEY: "abcdef0123456789", NEXT_PUBLIC_SITE_URL: "https://owner.example.org" }))
      .not.toBeNull();
  });

  it("the site-wide list is never empty (a sitewide write always names pages)", () => {
    expect(SITE_WIDE_PATHS.length).toBeGreaterThan(3);
  });
});
