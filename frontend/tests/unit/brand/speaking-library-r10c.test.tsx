import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));

import { parseLibrary, parseSpeaking, SHELVES, talkDate } from "@/lib/speaking-library";
import { launchChrome } from "@/lib/site-chrome";
import { parseFeatures } from "@/lib/public-site";
import { collectionPath, detailPath } from "@/lib/studio-allowlist";
import { makeCopy } from "@/lib/site-copy";
import { withArticle } from "@/components/admin/more/simple-list-editor";

describe("speaking and library (R10 part 3)", () => {
  it("parses topics and talks; unsafe links, bad dates and unapproved videos are dropped", () => {
    const page = parseSpeaking({ name: "Ade", topics: [{ title: "AI", formats: [{ key: "talk", label: "Talk" }, "x"] }, { title: "" }],
      talks: [{ title: "Demo day", date: "2025-03-14", url: "javascript:alert(1)", video_id: "short" }, { title: "Old", date: "14/03/2025" }] });
    expect(page.topics).toEqual([{ title: "AI", summary: "", audience: "", duration: "", formats: [{ key: "talk", label: "Talk" }] }]);
    expect(page.talks[0]).toMatchObject({ date: "2025-03-14", url: "", video_id: "" });
    expect(page.talks[1].date).toBeNull();
    expect(talkDate("2025-03-14")).toBe("March 2025");
    expect(talkDate(null)).toBe("");
  });

  it("parses books (unknown shelf becomes Read) and quotes", () => {
    const library = parseLibrary({ books: [{ title: "Deep Work", shelf: "reading", url: "https://example.com/x" }, { title: "X", shelf: "burned" }, { title: "" }],
      quotes: [{ text: "Simplicity.", author: "Dijkstra" }, { text: " " }] });
    expect(library.books.map((book) => [book.title, book.shelf])).toEqual([["Deep Work", "reading"], ["X", "read"]]);
    expect(library.quotes).toEqual([{ text: "Simplicity.", author: "Dijkstra", source: "" }]);
    expect(SHELVES.map((shelf) => shelf.key)).toEqual(["reading", "read", "want"]);
    expect(parseLibrary(undefined)).toEqual({ books: [], quotes: [] });
  });

  it("the pages join the footer menu only when switched on", () => {
    expect(launchChrome(["about", "contact"], "").footer_links.map((item) => item.key)).not.toContain("speaking");
    const chrome = launchChrome(["about", "contact", "speaking", "library"], "");
    expect(chrome.footer_links.map((item) => item.href)).toEqual(expect.arrayContaining(["/speaking", "/library"]));
    expect(chrome.header.map((item) => item.key)).not.toContain("speaking");
    expect(parseFeatures({ speaking_page: true })).toMatchObject({ speaking_page: true, library: false });
  });

  it("wording, Studio routes and the button article", () => {
    expect(makeCopy()("speaking.cta_href")).toBe("/contact?type=teaching_speaking");
    expect(makeCopy({ "speaking.cta_label": "Book me" })("speaking.cta_label")).toBe("Book me");
    for (const kind of ["speaking-topics", "books", "quotes"]) {
      expect(collectionPath(`editorial-${kind}`)).toBe(`/api/v1/admin/editorial/${kind}`);
      expect(detailPath(`editorial-${kind}`, "2")).toBe(`/api/v1/admin/editorial/${kind}/2`);
    }
    expect([withArticle("book"), withArticle("award"), withArticle("quote")]).toEqual(["a book", "an award", "a quote"]);
  });
});
