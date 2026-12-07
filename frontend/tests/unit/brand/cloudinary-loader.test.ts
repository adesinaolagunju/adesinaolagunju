import { describe, expect, it } from "vitest";
import { cloudinaryImageUrl } from "@/lib/cloudinary-loader";

const base = "https://res.cloudinary.com/test-cloud/image/upload/personal-brand/media/abc123.jpg";

describe("Cloudinary image loader", () => {
  it("adds f_auto, q_auto, the requested width and c_limit", () => {
    expect(cloudinaryImageUrl(base, 640)).toBe("https://res.cloudinary.com/test-cloud/image/upload/f_auto,q_auto,w_640,c_limit/personal-brand/media/abc123.jpg");
  });

  it("produces a URL for several widths, each with its own w_ value", () => {
    for (const width of [16, 384, 1080, 2048]) {
      expect(cloudinaryImageUrl(base, width)).toContain(`,w_${width},c_limit/`);
    }
  });

  it("uses the quality next/image asks for, clamped to 1..100", () => {
    expect(cloudinaryImageUrl(base, 800, 60)).toContain("q_60");
    expect(cloudinaryImageUrl(base, 800, 500)).toContain("q_100");
  });

  it("leaves non-Cloudinary URLs unchanged", () => {
    for (const src of ["/brand/portrait.jpg", "https://example.test/a.jpg", "http://res.cloudinary.com/test-cloud/image/upload/a.jpg"]) {
      expect(cloudinaryImageUrl(src, 640)).toBe(src);
    }
  });

  it("leaves a URL alone when it already has a transformation", () => {
    const transformed = "https://res.cloudinary.com/test-cloud/image/upload/w_100/personal-brand/media/abc.jpg";
    expect(cloudinaryImageUrl(transformed, 640)).toBe(transformed);
  });

  it("never produces a URL outside res.cloudinary.com", () => {
    for (const src of [base, "https://res.cloudinary.com/evil.example/image/upload/x.jpg", "https://evil.test/res.cloudinary.com/x"]) {
      const out = cloudinaryImageUrl(src, 320);
      expect(out === src || out.startsWith("https://res.cloudinary.com/")).toBe(true);
    }
  });
});
