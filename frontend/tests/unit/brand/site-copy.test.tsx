import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HomepageContent } from "@/components/public/homepage";
import { LAUNCH_LAYOUT, type Homepage } from "@/lib/public-home";
import { COPY_DEFAULTS, makeCopy, parseCopy } from "@/lib/site-copy";
import { launchChrome } from "@/lib/site-chrome";

vi.mock("next/image", () => ({ default: () => null }));

describe("site text (R6)", () => {
  it("keeps only known keys, non-empty text and safe links", () => {
    expect(parseCopy({
      "work.title": "  Things I built ", "unknown.key": "x", "contact.title": "   ", "footer.explore": 3,
      "home.hero.primary_href": "javascript:alert(1)", "home.hero.secondary_href": "https://cal.com/me",
      "home.closing.primary_href": "//evil.example",
    })).toEqual({ "work.title": "Things I built", "home.hero.secondary_href": "https://cal.com/me" });
    expect(parseCopy(null)).toEqual({});
    expect(parseCopy(["x"])).toEqual({});
  });

  it("uses the owner's wording, else the default", () => {
    const copy = makeCopy({ "work.title": "Things I built" });
    expect(copy("work.title")).toBe("Things I built");
    expect(copy("work.eyebrow")).toBe(COPY_DEFAULTS["work.eyebrow"]);
    expect(makeCopy()("footer.back_to_top")).toBe("Back to top");
  });

  it("the R6 pages are footer-only in the launch menu and appear only when switched on", () => {
    expect(launchChrome(["about", "contact"], "").footer_links.map((item) => item.key)).toEqual(["about", "contact"]);
    expect(launchChrome(["about", "contact", "now"], "").footer_links.map((item) => item.href)).toEqual(["/about", "/contact", "/now"]);
    expect(launchChrome(["about", "contact", "now"], "").header.map((item) => item.key)).toEqual(["about", "contact"]);
  });

  it("the home page hero and closing buttons follow the wording and links", () => {
    const data: Homepage = {
      name: "Fixture author", headline: "", bio: "", portrait: null, projects: [], articles: [], photos: [], initiatives: [],
      programmes: [], milestones: [], philosophy: null, enquiry_url: "", brand_statement: [], highlights: [], closing_invitation: "",
      story_excerpt: "", pillars: [], layout: LAUNCH_LAYOUT, services: [], skill_groups: [], credentials: [], gallery: [], testimonials: [], stats: [],
    };
    render(<HomepageContent data={data} copy={makeCopy({ "home.hero.primary_label": "See my products", "home.hero.primary_href": "https://cal.com/me",
      "home.closing.secondary_label": "Say hello" })} />);
    expect(screen.getByRole("link", { name: "See my products" })).toHaveAttribute("href", "https://cal.com/me");
    expect(screen.getByRole("link", { name: "Read my insights" })).toHaveAttribute("href", "/insights");
    expect(screen.getByRole("link", { name: "Say hello" })).toHaveAttribute("href", "/contact");
  });
});
