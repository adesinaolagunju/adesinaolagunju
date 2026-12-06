import { describe, expect, it } from "vitest";
import { photoBaseText, photoSlug, truncateAtWord } from "@/lib/gallery-slug";

describe("gallery slugs and titles", () => {
  it("names a photo after its caption, and falls back to the alt text", () => {
    expect(photoBaseText("Sunrise over the harbour", "A boat")).toBe("Sunrise over the harbour");
    expect(photoBaseText("", "A boat at dawn")).toBe("A boat at dawn");
  });

  it("makes a readable slug with no random suffix", () => {
    expect(photoSlug("Sunrise over the harbour", new Set())).toBe("sunrise-over-the-harbour");
  });

  it("adds -2, -3 on collisions", () => {
    const taken = new Set(["boat", "boat-2"]);
    expect(photoSlug("Boat", taken)).toBe("boat-3");
    expect(photoSlug("Boat", new Set(["boat"]))).toBe("boat-2");
  });

  it("caps the slug at 80 characters, even with a collision suffix", () => {
    const long = "word ".repeat(40);
    const slug = photoSlug(long, new Set([photoSlug(long, new Set())]));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-2")).toBe(true);
  });

  it("truncates titles at a word boundary", () => {
    expect(truncateAtWord("A short title", 120)).toBe("A short title");
    const cut = truncateAtWord("alpha beta gamma delta", 12);
    expect(cut).toBe("alpha beta");
  });
});
