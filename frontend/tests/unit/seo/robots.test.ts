import { describe, expect, it } from "vitest";
import { CRAWLERS, PRIVATE_PATHS, robotsRules } from "@/app/robots";

describe("robots.txt rules", () => {
  const rules = robotsRules(false, "https://example.test") as { rules: { userAgent: string; allow?: string; disallow?: string[] }[]; sitemap?: string };

  it("has a group for every crawler the owner listed, each allowing the site and disallowing private paths", () => {
    for (const bot of CRAWLERS) {
      const group = rules.rules.find((item) => item.userAgent === bot);
      expect(group, bot).toBeDefined();
      expect(group?.allow).toBe("/");
      for (const path of PRIVATE_PATHS) expect(group?.disallow, bot).toContain(path);
    }
  });

  it("keeps the default group, with /admin, /api/ and /search out", () => {
    const star = rules.rules.find((item) => item.userAgent === "*");
    expect(star?.disallow).toEqual(["/admin", "/api/", "/search"]);
  });

  it("names the sitemap with an absolute URL", () => {
    expect(rules.sitemap).toBe("https://example.test/sitemap.xml");
  });

  it("disallows everything on preview deployments", () => {
    expect(robotsRules(true, "https://example.test")).toEqual({ rules: [{ userAgent: "*", disallow: "/" }] });
  });

  it("omits the sitemap line when the site URL is missing or invalid", () => {
    expect((robotsRules(false, undefined) as { sitemap?: string }).sitemap).toBeUndefined();
    expect((robotsRules(false, "not a url") as { sitemap?: string }).sitemap).toBeUndefined();
  });
});
