import { describe, expect, it } from "vitest";
import { launchChrome, parseChrome, safeHref } from "@/lib/site-chrome";

describe("site chrome (R4)", () => {
  it("accepts internal paths, http(s), mailto and tel, and drops everything else", () => {
    for (const good of ["/contact", "/work/a-b?x=1#y", "https://cal.com/me", "mailto:me@example.org", "tel:+234 800 000 0000"]) {
      expect(safeHref(good), good).not.toBeNull();
    }
    for (const bad of ["javascript:alert(1)", "//evil.example", "data:text/html,x", "https://u:p@example.org", "/a b", "ftp://x.org", 42, ""]) {
      expect(safeHref(bad), String(bad)).toBeNull();
    }
  });

  it("rebuilds the launch menu when the payload has no chrome (older cached data)", () => {
    const chrome = parseChrome(undefined, ["about", "work", "contact", "experience"], "Headline");
    expect(chrome).toEqual(launchChrome(["about", "work", "contact", "experience"], "Headline"));
    expect(chrome.header.map((item) => item.label)).toEqual(["About", "Work", "Contact"]);
    expect(chrome.footer_links.map((item) => item.label)).toEqual(["About", "Work", "Contact", "Experience"]);
    expect(chrome.footer.back_to_top).toBe(true);
  });

  it("keeps valid entries from the backend and drops unsafe or malformed ones", () => {
    const chrome = parseChrome({
      header: [{ key: "about", label: "My story", href: "/about" }, { key: "x", label: "Bad", href: "javascript:1" }, { label: "", href: "/y" }],
      more: [{ key: "custom", label: "Newsletter", href: "https://example.org/n", new_tab: true }],
      footer_links: [],
      cta: { label: "Hire me", href: "https://cal.com/me" },
      availability: { status: "available", text: "Open to projects" },
      footer: { tagline: "", cta: { label: "Talk", href: "/contact", title: "Let's talk" }, note: "Made in Lagos", time_zone: "Africa/Lagos", back_to_top: false },
    }, [], "Fallback headline");
    expect(chrome.header).toEqual([{ key: "about", label: "My story", href: "/about", external: false, new_tab: false }]);
    expect(chrome.more[0]).toEqual({ key: "custom", label: "Newsletter", href: "https://example.org/n", external: true, new_tab: true });
    expect(chrome.cta).toEqual({ label: "Hire me", href: "https://cal.com/me", external: true });
    expect(chrome.availability).toEqual({ status: "available", text: "Open to projects" });
    expect(chrome.footer).toEqual({ tagline: "Fallback headline", cta: { label: "Talk", href: "/contact", external: false, title: "Let's talk" },
      note: "Made in Lagos", time_zone: "Africa/Lagos", back_to_top: false });
    expect(parseChrome({ availability: { status: "weird", text: "x" }, footer: { time_zone: "../../etc" } }, [], "").availability).toBeNull();
    expect(parseChrome({ footer: { time_zone: "../../etc" } }, [], "").footer.time_zone).toBeNull();
  });
});
