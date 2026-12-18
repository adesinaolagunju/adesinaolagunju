/** Phase R10 part 3: the /speaking and /library pages (client-safe types and parsing). */
export type Image = { url: string; alt: string; width: number; height: number };
export type SpeakingTopic = { title: string; summary: string; audience: string; duration: string; formats: { key: string; label: string }[] };
export type Talk = { title: string; slug: string; description: string; date: string | null; location: string; url: string; image: Image | null; video_id: string };
export type SpeakingPage = { name: string; topics: SpeakingTopic[]; talks: Talk[] };
export type Shelf = "reading" | "read" | "want";
export type Book = { title: string; author: string; shelf: Shelf; note: string; url: string; cover: Image | null };
export type Quote = { text: string; author: string; source: string };
export type LibraryPage = { books: Book[]; quotes: Quote[] };

/** Shelves in page order, with their headings. */
export const SHELVES: { key: Shelf; title: string }[] = [
  { key: "reading", title: "Reading now" }, { key: "read", title: "Read" }, { key: "want", title: "Want to read" },
];

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const records = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object") : []);

function httpUrl(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function image(value: unknown): Image | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  return typeof raw.url === "string" && typeof raw.width === "number" && typeof raw.height === "number"
    ? { url: raw.url, alt: text(raw.alt, 300), width: raw.width, height: raw.height } : null;
}

export function parseSpeaking(value: unknown): SpeakingPage {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    name: text(raw.name, 200),
    topics: records(raw.topics).flatMap((entry) => {
      const title = text(entry.title, 120);
      return title ? [{ title, summary: text(entry.summary, 600), audience: text(entry.audience, 120), duration: text(entry.duration, 60),
        formats: records(entry.formats).flatMap((format) => typeof format.key === "string" && typeof format.label === "string"
          ? [{ key: format.key.slice(0, 20), label: format.label.slice(0, 40) }] : []) }] : [];
    }).slice(0, 50),
    talks: records(raw.talks).flatMap((entry) => {
      const title = text(entry.title, 200);
      const date = typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) ? entry.date : null;
      const video = typeof entry.video_id === "string" && /^[A-Za-z0-9_-]{11}$/.test(entry.video_id) ? entry.video_id : "";
      return title ? [{ title, slug: text(entry.slug, 120), description: text(entry.description, 2000), date, location: text(entry.location, 250),
        url: httpUrl(entry.url), image: image(entry.image), video_id: video }] : [];
    }).slice(0, 100),
  };
}

export function parseLibrary(value: unknown): LibraryPage {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    books: records(raw.books).flatMap((entry) => {
      const title = text(entry.title, 200);
      const shelf = SHELVES.some((item) => item.key === entry.shelf) ? entry.shelf as Shelf : "read";
      return title ? [{ title, author: text(entry.author, 160), shelf, note: text(entry.note, 500), url: httpUrl(entry.url), cover: image(entry.cover) }] : [];
    }).slice(0, 300),
    quotes: records(raw.quotes).flatMap((entry) => {
      const quote = text(entry.text, 600);
      return quote ? [{ text: quote, author: text(entry.author, 160), source: text(entry.source, 200) }] : [];
    }).slice(0, 100),
  };
}

/** "March 2025" (UTC, so the server and browser agree). */
export function talkDate(date: string | null): string {
  if (!date) return "";
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
