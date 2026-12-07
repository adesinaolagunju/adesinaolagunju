import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** WCAG 2.x contrast. Tokens are read from app/globals.css, so the test checks what ships. */
function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
  const linear = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const css = readFileSync(path.resolve(__dirname, "..", "..", "..", "app", "globals.css"), "utf8");
const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
function token(name: string): string {
  const match = root.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`token --${name} is not a hex colour in :root`);
  return match[1];
}
const T = { navy: token("navy"), green: token("green"), gold: token("gold"), paper: token("paper"), ink: token("ink"), muted: token("muted"), line: token("line") };

describe("brand colour tokens", () => {
  // Text and background pairs the design actually uses. Each must meet WCAG AA for normal text (4.5:1).
  const pairs: [text: keyof typeof T, background: keyof typeof T][] = [
    ["ink", "paper"], ["muted", "paper"], ["green", "paper"], ["paper", "navy"], ["gold", "navy"],
    ["navy", "gold"], ["paper", "green"], ["ink", "line"],
  ];
  for (const [text, background] of pairs) {
    it(`${text} on ${background} is at least 4.5:1`, () => {
      expect(contrast(T[text], T[background])).toBeGreaterThanOrEqual(4.5);
    });
  }

  // Code blocks sit on a slightly darker paper (#F1F0EA) that is not a named token; the pairs used there are checked here.
  const codePaper = "#F1F0EA";
  for (const [label, colour] of [["ink", T.ink], ["green", T.green], ["muted", T.muted], ["navy", T.navy]] as const) {
    it(`${label} code text on the code background is at least 4.5:1`, () => {
      expect(contrast(colour, codePaper)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("gold is never text on paper (it is about 1.8:1)", () => {
    expect(contrast(T.gold, T.paper)).toBeLessThan(3);
  });

  it("gold text only appears on navy, in the selectors allowed to use it", () => {
    // Every rule that sets gold as a text colour must be one of these navy-context selectors.
    const allowed = [".home-eyebrow", ".home-story-link", ".home-quote .home-link", ".home-quote", ".gallery-dialog-text a"];
    const goldText = [...css.matchAll(/([^{}]+)\{[^}]*?(?<![\w-])color:\s*(?:var\(--gold\)|var\(--brand-gold\)|#e5b45a)[^}]*\}/g)].map((match) => match[1].trim().split("\n").pop()!.trim());
    const offenders = goldText.filter((selector) => !allowed.some((item) => selector.includes(item)));
    expect(offenders).toEqual([]);
  });

  it("the dark theme is gone: no prefers-color-scheme or data-theme rules", () => {
    expect(css.includes("prefers-color-scheme")).toBe(false);
    expect(css.includes("data-theme")).toBe(false);
  });
});
