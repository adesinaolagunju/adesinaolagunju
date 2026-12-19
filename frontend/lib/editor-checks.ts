/**
 * Phase R9: the "Checks" in the editor side panel. Pure functions (unit-tested in tests/unit/editor-checks.test.ts):
 * each check says what is fine or what to fix, in plain words. "warn" items make the public page weaker or emptier;
 * "info" items are suggestions.
 */
export type Check = { key: string; tone: "ok" | "warn" | "info"; text: string };

/** Search engines show about this many characters of a description. */
export const META_RANGE = { min: 120, max: 160 } as const;
/** Social cards and the case-study header look sharp from this width. */
export const COVER_MIN_WIDTH = 1200;

type Cover = { width: number; height: number; visibility?: string } | null | undefined;

function coverChecks(cover: Cover, required: boolean): Check[] {
  if (!cover) return [{ key: "cover", tone: required ? "warn" : "info", text: "Add a cover image. It is used on cards and in link previews." }];
  if (cover.visibility === "private") return [{ key: "cover", tone: "warn", text: "The cover image is private, so it will not show. Make it public in Media." }];
  if (cover.width < COVER_MIN_WIDTH) return [{ key: "cover", tone: "warn", text: `The cover is ${cover.width} px wide; use one at least ${COVER_MIN_WIDTH} px wide so it stays sharp.` }];
  return [{ key: "cover", tone: "ok", text: `Cover image is ${cover.width} × ${cover.height} px.` }];
}

export function metaCheck(description: string, fallbackLabel: string): Check {
  const length = description.trim().length;
  if (!length) return { key: "meta", tone: "info", text: `No search description: search engines will use the ${fallbackLabel}.` };
  if (length < META_RANGE.min) return { key: "meta", tone: "info", text: `Search description is ${length} characters; ${META_RANGE.min}–${META_RANGE.max} reads best.` };
  if (length > META_RANGE.max) return { key: "meta", tone: "warn", text: `Search description is ${length} characters; search engines cut it after about ${META_RANGE.max}.` };
  return { key: "meta", tone: "ok", text: `Search description is ${length} characters.` };
}

export type WorkCheckInput = {
  summary: string; categories: number[]; meta_description: string; is_confidential: boolean;
  sections: { body: string; status: string }[];
  metrics: { label: string; value: string; claim_approved: boolean; evidence_note: string }[];
};

/** How many sections with text are still drafts (they do not show on the public page). */
export function draftSections(sections: WorkCheckInput["sections"]): number {
  return sections.filter((section) => section.body.trim() && section.status !== "published").length;
}

export function workChecks(project: WorkCheckInput, cover: Cover): Check[] {
  const checks: Check[] = [];
  if (project.is_confidential) checks.push({ key: "confidential", tone: "warn", text: "Confidential: this case study is never shown on the public site." });
  const written = project.sections.filter((section) => section.body.trim());
  const drafts = draftSections(project.sections);
  if (!written.length) checks.push({ key: "sections", tone: "warn", text: "No sections yet. Add the problem, your approach and the outcome." });
  else if (drafts) checks.push({ key: "sections", tone: "warn", text: `${drafts} of ${written.length} sections ${drafts === 1 ? "is a draft" : "are drafts"} and will not show on the page.` });
  else checks.push({ key: "sections", tone: "ok", text: `${written.length} ${written.length === 1 ? "section" : "sections"}, all published.` });
  checks.push(...coverChecks(cover, true));
  checks.push(project.summary.trim() ? { key: "summary", tone: "ok", text: "Summary written." } : { key: "summary", tone: "warn", text: "Add a summary. It is shown on the Work page and in search results." });
  if (!project.categories.length) checks.push({ key: "categories", tone: "warn", text: "Tick at least one category." });
  const metrics = project.metrics.filter((metric) => metric.label.trim() || metric.value.trim());
  const unapproved = metrics.filter((metric) => !metric.claim_approved).length;
  if (unapproved) checks.push({ key: "metrics", tone: "info", text: `${unapproved} ${unapproved === 1 ? "result is" : "results are"} not approved yet, so ${unapproved === 1 ? "it is" : "they are"} hidden.` });
  checks.push(metaCheck(project.meta_description, "summary"));
  return checks;
}

export type ArticleCheckInput = { title: string; excerpt: string; meta_description: string; category: number | null; plain_text_length: number; topic_draft?: string };

export function articleChecks(article: ArticleCheckInput, cover: Cover): Check[] {
  const checks: Check[] = [];
  const words = Math.round(article.plain_text_length / 6);
  if (words < 150) checks.push({ key: "length", tone: "info", text: words ? `About ${words} words so far.` : "The article has no text yet." });
  else checks.push({ key: "length", tone: "ok", text: `About ${words} words, ${Math.max(1, Math.round(words / 225))} min read.` });
  if (article.title.trim().length > 70) checks.push({ key: "title", tone: "info", text: `The title is ${article.title.trim().length} characters; search results show about 60–70.` });
  checks.push(article.excerpt.trim() ? { key: "excerpt", tone: "ok", text: "Excerpt written." } : { key: "excerpt", tone: "warn", text: "Add an excerpt. It is shown on the Insights page and in link previews." });
  if (!article.category) checks.push({ key: "topic", tone: "warn", text: "Choose a topic." });
  else if (article.topic_draft) checks.push({ key: "topic", tone: "info", text: `The topic “${article.topic_draft}” is a draft. Publishing the article publishes the topic too.` });
  checks.push(...coverChecks(cover, false));
  checks.push(metaCheck(article.meta_description, "excerpt"));
  return checks;
}

/** Fixes first, then suggestions, then what is fine. */
export function orderChecks(checks: Check[]): Check[] {
  const rank = { warn: 0, info: 1, ok: 2 } as const;
  return [...checks].sort((a, b) => rank[a.tone] - rank[b.tone]);
}

/** Trims text for the search result preview the way search engines roughly do. */
export function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

type DocNode = { type?: string; text?: string; content?: DocNode[] };
/** Characters of text in a rich-text document (for the word count in the checks). */
export function documentTextLength(node: DocNode | null | undefined): number {
  if (!node) return 0;
  const own = typeof node.text === "string" ? node.text.length : 0;
  const children = Array.isArray(node.content) ? node.content.reduce((total, child) => total + documentTextLength(child) + 1, 0) : 0;
  return own + children;
}
