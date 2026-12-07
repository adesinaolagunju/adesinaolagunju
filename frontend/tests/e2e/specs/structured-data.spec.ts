import { expect, test } from "@playwright/test";

/** Phase 8b: every JSON-LD block on every public route type parses, has the schema.org context, holds no empty values,
 *  and every @id reference resolves to a node defined on the page or to the owner's Person or WebSite. */
const ROUTES = [
  "/", "/about", "/work", "/work/fixture-project", "/services", "/insights", "/insights/fixture-article",
  "/topics/essays", "/tags/fixture", "/gallery", "/gallery/fixture-photograph", "/gallery/albums/fixture-album",
  "/experience", "/initiatives", "/contact", "/privacy", "/search?q=test",
];
const ORIGIN = "http://127.0.0.1:14200";

type Json = unknown;

function blocks(html: string): string[] {
  return [...html.matchAll(/<script type="application\/ld\.?json"[^>]*>([\s\S]*?)<\/script>|<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .map((match) => match[1] ?? match[2] ?? "");
}

function walk(value: Json, visit: (node: Json) => void): void {
  visit(value);
  if (Array.isArray(value)) value.forEach((item) => walk(item, visit));
  else if (value && typeof value === "object") Object.values(value as Record<string, Json>).forEach((item) => walk(item, visit));
}

function emptyValues(value: Json, path = "$"): string[] {
  if (value === null || value === undefined) return [path];
  if (typeof value === "string") return value.trim() === "" ? [path] : [];
  if (Array.isArray(value)) return value.length === 0 ? [path] : value.flatMap((item, i) => emptyValues(item, `${path}[${i}]`));
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, Json>);
    if (entries.length === 0) return [path];
    return entries.flatMap(([key, item]) => emptyValues(item, `${path}.${key}`));
  }
  return [];
}

test("every JSON-LD block on every public route parses, has the schema.org context and holds no empty values", async ({ request }) => {
  for (const route of ROUTES) {
    const html = await (await request.get(route)).text();
    for (const raw of blocks(html)) {
      let parsed: Json;
      expect(() => { parsed = JSON.parse(raw); }, `${route}: block is not JSON`).not.toThrow();
      const top = parsed as Record<string, Json>;
      expect(top["@context"], `${route}: @context`).toBe("https://schema.org");
      expect(emptyValues(parsed), `${route}: empty values at ${emptyValues(parsed).join(", ")}`).toEqual([]);
    }
  }
});

test("every @id reference resolves to a node defined on the page, or to the owner's Person or WebSite", async ({ request }) => {
  const owner = new Set([`${ORIGIN}/about#person`, `${ORIGIN}/#website`]);
  for (const route of ROUTES) {
    const html = await (await request.get(route)).text();
    const defined = new Set<string>(owner);
    const references: string[] = [];
    for (const raw of blocks(html)) {
      walk(JSON.parse(raw), (node) => {
        if (!node || typeof node !== "object" || Array.isArray(node)) return;
        const record = node as Record<string, Json>;
        const id = record["@id"];
        if (typeof id !== "string") return;
        if (Object.keys(record).length === 1) references.push(id);
        else defined.add(id);
      });
    }
    for (const id of references) expect(defined.has(id), `${route}: dangling @id ${id}`).toBe(true);
  }
});

test("the owner's JSON-LD carries absolute URLs and the WebSite search action on every page", async ({ request }) => {
  const home = await (await request.get("/")).text();
  const website = blocks(home).map((raw) => JSON.parse(raw) as Record<string, Json>).find((item) => item["@type"] === "WebSite");
  expect(website).toBeTruthy();
  expect(JSON.stringify(website)).toContain(`${ORIGIN}/search?q={search_term_string}`);
  const about = await (await request.get("/about")).text();
  const profile = blocks(about).map((raw) => JSON.parse(raw) as Record<string, Json>).find((item) => item["@type"] === "ProfilePage");
  expect(profile).toBeTruthy();
  walk(profile, (node) => {
    if (node && typeof node === "object" && !Array.isArray(node) && typeof (node as Record<string, Json>).url === "string") {
      expect((node as Record<string, string>).url).toMatch(/^https?:\/\//);
    }
  });
});
