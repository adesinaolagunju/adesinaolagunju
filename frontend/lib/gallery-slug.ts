import { slugify } from "@/lib/slug";

/** The text a photo is named after: its caption when there is one, otherwise its alt text. */
export function photoBaseText(caption: string, alt: string): string {
  return caption.trim() || alt.trim();
}

/** A title cut at a word boundary, at most `max` characters. */
export function truncateAtWord(text: string, max = 120): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > 0 ? cut.slice(0, space) : clean.slice(0, max)).replace(/[.,;:!?-]+$/, "");
}

/**
 * A readable slug from the base text (at most 80 characters). When it is already taken, -2, -3 … is appended.
 * Existing photos keep their slugs; only new photos use this rule.
 */
export function photoSlug(base: string, taken: ReadonlySet<string>): string {
  const root = slugify(base).slice(0, 80).replace(/-+$/, "") || "photo";
  if (!taken.has(root)) return root;
  for (let index = 2; ; index += 1) {
    const candidate = `${root.slice(0, 80 - String(index).length - 1)}-${index}`;
    if (!taken.has(candidate)) return candidate;
  }
}
