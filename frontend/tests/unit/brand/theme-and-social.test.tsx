import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChannelCards, SocialIconRow, channelsFor } from "@/components/public/social-icons";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { tagsForWrite } from "@/lib/public-revalidation";
import type { PublicSocialLink } from "@/lib/public-site";
import { PLATFORMS, platformInfo } from "@/lib/social-platforms";
import { collectionPath } from "@/lib/studio-allowlist";
import { cleanTheme, colourModeScript, ORIGINAL_THEME, THEME_STORAGE_KEY, themeStylesheet, TOKEN_KEYS } from "@/lib/theme-tokens";

describe("theme tokens (R1)", () => {
  it("keeps the Original preset identical to the stylesheet defaults in globals.css", () => {
    const css = readFileSync(resolve(__dirname, "../../../app/globals.css"), "utf8");
    const root = css.slice(css.indexOf(":root, .site-theme {"), css.indexOf("}", css.indexOf(":root, .site-theme {")));
    for (const key of TOKEN_KEYS) {
      const match = root.match(new RegExp(`--color-${key.replaceAll("_", "-")}: (#[0-9a-f]{6});`));
      expect(match?.[1].toUpperCase(), key).toBe(ORIGINAL_THEME.light[key]);
    }
  });

  it("drops anything that is not #RRGGBB or an allow-listed font, falling back to Original", () => {
    const theme = cleanTheme({
      preset: "ocean</style>", fonts: { heading: "comic-sans", body: "sora", reading: "lora" }, allow_dark_mode: false,
      light: { ...ORIGINAL_THEME.light, primary: "#0b3954", accent: "red;}body{display:none", text: "#12345" },
      dark: "nope",
    });
    expect(theme.preset).toBe("original");
    expect(theme.fonts).toEqual({ heading: "montserrat", body: "sora", reading: "lora" });
    expect(theme.light.primary).toBe("#0B3954");
    expect(theme.light.accent).toBe(ORIGINAL_THEME.light.accent);
    expect(theme.light.text).toBe(ORIGINAL_THEME.light.text);
    expect(theme.dark).toEqual(ORIGINAL_THEME.dark);
    expect(theme.allow_dark_mode).toBe(false);
    expect(cleanTheme(null)).toBe(ORIGINAL_THEME);
  });

  it("writes a stylesheet scoped to the public site, with a dark block only when dark mode is allowed", () => {
    const css = themeStylesheet(ORIGINAL_THEME);
    expect(css.startsWith(".site-theme{")).toBe(true);
    expect(css).toContain("--color-primary:#14213D;");
    expect(css).toContain("--font-heading-face:var(--font-montserrat);");
    expect(css).toContain('html[data-theme="dark"] .site-theme{--color-primary:#0A101E;');
    expect(css).not.toMatch(/[<>]/);
    expect(themeStylesheet({ ...ORIGINAL_THEME, allow_dark_mode: false })).not.toContain("data-theme");
  });

  it("restores a remembered dark choice before paint, and never when dark mode is off", () => {
    expect(colourModeScript(true)).toContain(JSON.stringify(THEME_STORAGE_KEY));
    expect(colourModeScript(true)).toContain('setAttribute("data-theme","dark")');
    expect(colourModeScript(false)).toContain('removeAttribute("data-theme")');
  });

  it("routes theme saves to every public page and keeps previews out of revalidation and inside the allow-list", () => {
    expect(tagsForWrite("/api/v1/admin/theme")).toEqual([PUBLIC_TAGS.all, PUBLIC_TAGS.theme]);
    expect(tagsForWrite("/api/v1/admin/theme/preview")).toEqual([]);
    expect(collectionPath("theme")).toBe("/api/v1/admin/theme");
    expect(collectionPath("theme-preview")).toBe("/api/v1/admin/theme/preview");
  });
});

const link = (platform: string, placements: PublicSocialLink["placements"], label = ""): PublicSocialLink =>
  ({ platform, placements, label, url: `https://${platform === "x" ? "x.com" : `${platform}.com`}/someone`, primary: false });

describe("social icons (R2)", () => {
  it("has an icon for every platform and falls back for unknown keys", () => {
    for (const [key, info] of Object.entries(PLATFORMS)) {
      expect(info.name, key).toBeTruthy();
      expect("path" in info.icon ? info.icon.path.length : info.icon.generic.length, key).toBeGreaterThan(0);
    }
    expect(platformInfo("myspace")).toBe(PLATFORMS.other);
  });

  it("puts email and WhatsApp first in the footer, then the links placed there, in order", () => {
    const channels = channelsFor("footer", [link("github", ["footer"]), link("x", ["contact"]), link("linkedin", ["footer", "hero"], "Hire me")],
      { email: "owner@example.test", whatsapp: "2348000000000" });
    expect(channels.map((channel) => channel.label)).toEqual(["Email", "WhatsApp", "GitHub", "Hire me"]);
    expect(channels[1].href).toBe("https://wa.me/2348000000000");
    expect(channelsFor("hero", [link("github", ["footer"]), link("linkedin", ["hero"])], { email: "a@b.co", whatsapp: "" })
      .map((channel) => channel.label)).toEqual(["LinkedIn"]);
  });

  it("renders icon-only buttons with accessible names and no visible text labels", () => {
    const channels = channelsFor("footer", [link("github", ["footer"])], { email: "owner@example.test", whatsapp: "" });
    const { container } = render(<SocialIconRow channels={channels} label="Contact and social links" />);
    expect(screen.getByRole("list", { name: "Contact and social links" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "GitHub (opens in a new tab)" }).getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: "Email" }).getAttribute("href")).toBe("mailto:owner@example.test");
    expect(container.querySelectorAll("svg[aria-hidden='true']").length).toBe(2);
    // The only text is screen-reader text.
    expect([...container.querySelectorAll("a")].every((anchor) => anchor.querySelector(".sr-only"))).toBe(true);
  });

  it("treats links cached before R2 (no platform or placements) as footer and contact links", () => {
    const legacy = { label: "Old link", url: "https://example.org/me" } as unknown as PublicSocialLink;
    expect(channelsFor("footer", [legacy]).map((channel) => channel.label)).toEqual(["Old link"]);
    expect(channelsFor("hero", [legacy])).toEqual([]);
  });

  it("shows contact cards with the address", () => {
    render(<ChannelCards channels={channelsFor("contact", [link("github", ["contact"])], { email: "", whatsapp: "2348000000000" })} />);
    expect(screen.getByText("+2348000000000")).toBeTruthy();
    expect(screen.getByText("github.com/someone")).toBeTruthy();
  });
});
