import "server-only";
import { revalidateTag } from "next/cache";
import { PUBLIC_TAGS, type PublicTag } from "@/lib/public-tags";

/**
 * Studio writes that have no public output. Contact messages, audit, analytics and the
 * overview are owner-only data.
 */
const NO_PUBLIC_OUTPUT = /^\/api\/v1\/admin\/(?:contact|audit|analytics|overview)(?:\/|$)/;

/**
 * Backend write path -> public tags it changes. Profile, settings, social links and media
 * (visibility, metadata, uploads, deletes) change the identity every page is built from, so
 * they expire everything. Other writes expire their collection plus the discovery feed.
 * A write that matches no rule expires everything: an unknown write must never leave stale pages.
 */
const RULES: [RegExp, PublicTag[]][] = [
  [/^\/api\/v1\/admin\/(?:profiles|social-links|media)(?:\/|$)/, [PUBLIC_TAGS.all]],
  [/^\/api\/v1\/admin\/privacy(?:\/|$)/, [PUBLIC_TAGS.site]],
  [/^\/api\/v1\/admin\/identity(?:\/|$)/, [PUBLIC_TAGS.identity, PUBLIC_TAGS.discovery]],
  [/^\/api\/v1\/admin\/career(?:\/|$)/, [PUBLIC_TAGS.career]],
  [/^\/api\/v1\/admin\/portfolio(?:\/|$)/, [PUBLIC_TAGS.portfolio, PUBLIC_TAGS.discovery]],
  [/^\/api\/v1\/admin\/writing(?:\/|$)/, [PUBLIC_TAGS.articles, PUBLIC_TAGS.topics, PUBLIC_TAGS.discovery]],
  [/^\/api\/v1\/admin\/gallery(?:\/|$)/, [PUBLIC_TAGS.gallery, PUBLIC_TAGS.albums, PUBLIC_TAGS.discovery]],
  [/^\/api\/v1\/admin\/professional(?:\/|$)/, [PUBLIC_TAGS.professional]],
  [/^\/api\/v1\/admin\/editorial(?:\/|$)/, [PUBLIC_TAGS.editorial]],
];

/** The public tags a successful write must expire. Exported for tests. */
export function tagsForWrite(path: string): PublicTag[] {
  if (NO_PUBLIC_OUTPUT.test(path)) return [];
  for (const [pattern, tags] of RULES) if (pattern.test(path)) return tags;
  return [PUBLIC_TAGS.all];
}

/**
 * Expire the public tags after an authenticated write succeeds. `expire: 0` means the owner's
 * next public request revalidates before it is served (a Route Handler cannot use `updateTag`).
 * Only fixed tags are used: no request body, slug, user identity or content reaches this code.
 */
export function revalidatePublicAfterWrite(path: string): void {
  const tags = tagsForWrite(path);
  if (!tags.length) return;
  let failures = 0;
  for (const tag of tags) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      failures += 1;
    }
  }
  if (failures) console.error("public_revalidation_failed", { failedTags: failures });
  else console.info("public_revalidation_requested", { tags: tags.length });
}
