"use client";

import Link from "next/link";
import { s, TabbedListsPage, type TabSpec } from "@/components/admin/more/more-content-page";

/** Phase R10 part 3: Studio ▸ Content ▸ Speaking and ▸ Library (ordered lists; the pages are switched on in Features). */
const FORMATS = [{ value: "keynote", label: "Keynote" }, { value: "talk", label: "Talk" }, { value: "workshop", label: "Workshop" },
  { value: "panel", label: "Panel" }, { value: "podcast", label: "Podcast" }, { value: "training", label: "Training" }];
const FORMAT_LABEL = Object.fromEntries(FORMATS.map((item) => [item.value, item.label]));

const SPEAKING: Record<string, TabSpec> = {
  topics: {
    label: "Topics", intro: "What you speak on. Organisers use this to decide whether to invite you.", feature: "speaking_page", featureName: "The speaking page",
    spec: { resource: "editorial-speaking-topics", noun: "topic", empty: "No topics yet. Two to four clear topics work best.",
      summary: (item) => s(item.title),
      detail: (item) => [Array.isArray(item.formats) ? (item.formats as string[]).map((key) => FORMAT_LABEL[key] ?? key).join(", ") : "",
        s(item.duration), s(item.audience)].filter(Boolean).join(" · "),
      fields: [
        { key: "title", label: "Topic", kind: "text", required: true, max: 120, placeholder: "Teaching code to complete beginners" },
        { key: "summary", label: "Summary (optional)", kind: "textarea", max: 600, hint: "Two or three sentences: what the audience takes away." },
        { key: "formats", label: "Formats", kind: "checkboxes", options: FORMATS, hint: "Tick every format you offer for this topic." },
        { key: "audience", label: "Audience (optional)", kind: "text", max: 120, placeholder: "Educators, junior developers" },
        { key: "duration", label: "Length (optional)", kind: "text", max: 60, placeholder: "30–45 minutes" },
      ] },
  },
};

const LIBRARY: Record<string, TabSpec> = {
  books: {
    label: "Books", intro: "Books you are reading, have read, or recommend. A short note says why each one matters to you.", feature: "library",
    featureName: "The library page",
    spec: { resource: "editorial-books", noun: "book", empty: "No books yet.",
      summary: (item) => s(item.title),
      detail: (item) => [s(item.author), ({ reading: "Reading now", read: "Read", want: "Want to read" } as Record<string, string>)[s(item.shelf)]].filter(Boolean).join(" · "),
      fields: [
        { key: "title", label: "Title", kind: "text", required: true, max: 200 },
        { key: "author", label: "Author (optional)", kind: "text", max: 160 },
        { key: "shelf", label: "Shelf", kind: "select", options: [{ value: "read", label: "Read" }, { value: "reading", label: "Reading now" },
          { value: "want", label: "Want to read" }] },
        { key: "note", label: "Why it matters (optional)", kind: "textarea", max: 500 },
        { key: "cover", label: "Cover (optional)", kind: "image", hint: "A public image of the cover. A plain card is shown otherwise." },
        { key: "url", label: "Link (optional)", kind: "url", max: 500, placeholder: "https://…", hint: "Where to find the book." },
      ] },
  },
  quotes: {
    label: "Quotes", intro: "Words you return to, shown as text (readable by everyone and by search engines).", feature: "library", featureName: "The library page",
    spec: { resource: "editorial-quotes", noun: "quote", empty: "No quotes yet.",
      summary: (item) => `“${s(item.text).slice(0, 80)}${s(item.text).length > 80 ? "…" : ""}”`, detail: (item) => [s(item.author), s(item.source)].filter(Boolean).join(", "),
      fields: [
        { key: "text", label: "Quote", kind: "textarea", required: true, max: 600 },
        { key: "author", label: "Who said it (optional)", kind: "text", max: 160 },
        { key: "source", label: "Source (optional)", kind: "text", max: 200, placeholder: "Book, talk or year" },
      ] },
  },
};

export function SpeakingStudioPage() {
  return <TabbedListsPage title="Speaking" intro="Your speaking topics, shown on /speaking with your past talks and an invitation button." tabs={SPEAKING}
    footer={<p className="ds-muted text-sm">Past talks are your published speaking events:{" "}
      <Link className="ds-link" href="/admin/initiatives">add or edit them in Initiatives</Link>. The button and headings are in{" "}
      <Link className="ds-link" href="/admin/site-text">Site text</Link>.</p>} />;
}

export function LibraryStudioPage() {
  return <TabbedListsPage title="Library" intro="Books and quotes for your /library page. Use the arrows to change the order." tabs={LIBRARY} />;
}
