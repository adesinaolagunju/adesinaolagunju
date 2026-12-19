import { describe, expect, it } from "vitest";
import { articleChecks, clip, documentTextLength, draftSections, metaCheck, orderChecks, workChecks, type WorkCheckInput } from "@/lib/editor-checks";
import { toReadingArticle } from "@/lib/admin-preview-shape";
import { isSaveShortcut } from "@/components/admin/ui/editor-shell";

const project = (overrides: Partial<WorkCheckInput> = {}): WorkCheckInput => ({
  summary: "A summary.", categories: [1], meta_description: "", is_confidential: false,
  sections: [{ body: "Text", status: "published" }], metrics: [], ...overrides,
});
const wideCover = { width: 1600, height: 900, visibility: "public" };
const tone = (checks: { key: string; tone: string }[], key: string) => checks.find((check) => check.key === key)?.tone;

describe("workChecks", () => {
  it("is ready to publish when sections, cover, summary and category are in place", () => {
    const checks = workChecks(project(), wideCover);
    expect(checks.filter((check) => check.tone === "warn")).toEqual([]);
  });

  it("counts draft sections that have text, and ignores empty ones", () => {
    const sections = [{ body: "A", status: "draft" }, { body: "B", status: "published" }, { body: " ", status: "draft" }];
    expect(draftSections(sections)).toBe(1);
    const check = workChecks(project({ sections }), wideCover).find((item) => item.key === "sections");
    expect(check).toMatchObject({ tone: "warn", text: "1 of 2 sections is a draft and will not show on the page." });
  });

  it("warns about a missing, private or small cover", () => {
    expect(tone(workChecks(project(), null), "cover")).toBe("warn");
    expect(tone(workChecks(project(), { ...wideCover, visibility: "private" }), "cover")).toBe("warn");
    expect(workChecks(project(), { width: 800, height: 600 }).find((check) => check.key === "cover")?.text).toContain("800 px");
  });

  it("notes unapproved results, confidentiality, missing summary and categories", () => {
    const checks = workChecks(project({ summary: "", categories: [], is_confidential: true,
      metrics: [{ label: "Faster", value: "2x", claim_approved: false, evidence_note: "" }, { label: "", value: "", claim_approved: false, evidence_note: "" }] }), wideCover);
    expect(tone(checks, "summary")).toBe("warn");
    expect(tone(checks, "categories")).toBe("warn");
    expect(tone(checks, "confidential")).toBe("warn");
    expect(checks.find((check) => check.key === "metrics")?.text).toBe("1 result is not approved yet, so it is hidden.");
  });
});

describe("articleChecks", () => {
  it("estimates words and asks for an excerpt and a topic", () => {
    const checks = articleChecks({ title: "T", excerpt: "", meta_description: "", category: null, plain_text_length: 6 * 600 }, null);
    expect(checks.find((check) => check.key === "length")?.text).toBe("About 600 words, 3 min read.");
    expect(tone(checks, "excerpt")).toBe("warn");
    expect(tone(checks, "topic")).toBe("warn");
    // The cover is optional for an article.
    expect(tone(checks, "cover")).toBe("info");
  });

  it("flags a long title", () => {
    const checks = articleChecks({ title: "x".repeat(80), excerpt: "E", meta_description: "", category: 1, plain_text_length: 0 }, null);
    expect(checks.find((check) => check.key === "title")?.text).toContain("80 characters");
  });
});

describe("metaCheck, orderChecks and clip", () => {
  it("rates the search description by length", () => {
    expect(metaCheck("", "summary").text).toContain("will use the summary");
    expect(metaCheck("x".repeat(50), "summary").tone).toBe("info");
    expect(metaCheck("x".repeat(140), "summary").tone).toBe("ok");
    expect(metaCheck("x".repeat(170), "summary").tone).toBe("warn");
  });

  it("puts fixes first, then tips, then what is done", () => {
    const ordered = orderChecks([{ key: "a", tone: "ok", text: "" }, { key: "b", tone: "info", text: "" }, { key: "c", tone: "warn", text: "" }]);
    expect(ordered.map((check) => check.key)).toEqual(["c", "b", "a"]);
  });

  it("clips long text with an ellipsis and collapses spaces", () => {
    expect(clip("a  b\nc", 10)).toBe("a b c");
    expect(clip("abcdefghij", 5)).toBe("abcd…");
  });

  it("counts the text in a rich-text document", () => {
    expect(documentTextLength({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] })).toBe(7);
    expect(documentTextLength(null)).toBe(0);
  });
});

describe("isSaveShortcut", () => {
  const key = (overrides: Partial<KeyboardEvent>) => ({ key: "s", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...overrides });
  it("accepts Ctrl+S and Cmd+S only", () => {
    expect(isSaveShortcut(key({ ctrlKey: true }))).toBe(true);
    expect(isSaveShortcut(key({ metaKey: true, key: "S" }))).toBe(true);
    expect(isSaveShortcut(key({}))).toBe(false);
    expect(isSaveShortcut(key({ ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isSaveShortcut(key({ ctrlKey: true, key: "p" }))).toBe(false);
  });
});

describe("toReadingArticle", () => {
  const raw = { slug: "a", title: "A", safe_html: "<p>x</p>", headings: [], references: [], tags: [], author: "Owner",
    topic: { name: "", slug: "" }, published_at: null, canonical_url: "" };
  it("fills the public reading shape for a draft", () => {
    const article = toReadingArticle(raw, "2026-01-01T00:00:00Z");
    expect(article).toMatchObject({ published_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", related: [], topic: null, seo: { canonical_url: "" } });
  });

  it("keeps a real topic and rejects a payload without HTML", () => {
    expect(toReadingArticle({ ...raw, topic: { name: "Essays", slug: "essays" } })?.topic).toEqual({ name: "Essays", slug: "essays" });
    expect(toReadingArticle({ title: "A" })).toBeNull();
    expect(toReadingArticle(null)).toBeNull();
  });
});
