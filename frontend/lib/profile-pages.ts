/**
 * Pure helpers for the About and Experience pages (phase R7). No server-only imports, so unit tests can use them.
 */
import type { PublicExperience } from "./career";

/** Up to two initials for a monogram ("Ajobabalaje Labs" → "AL"); punctuation is skipped. */
export function initialsOf(name: string): string {
  return name.split(/\s+/).map((part) => part.replace(/[^\p{L}\p{N}]/gu, "")[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}

/** Paragraphs of a stored body (blank lines separate them). */
export function paragraphsOf(body: string): string[] {
  return body.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
}

/**
 * A value stored as one row listing several values ("Truth · Courage · Service", or one per line) becomes a list of
 * tiles. Only short items qualify, so a sentence that happens to contain "·" stays a paragraph.
 */
export function valueItems(body: string): string[] | null {
  const parts = body.split(/\s*[·•]\s*|\n+/).map((part) => part.trim()).filter(Boolean);
  return parts.length >= 2 && parts.every((part) => part.length <= 60) ? parts : null;
}

/** Consecutive roles at the same organisation share one heading, like a professional network profile. */
export type RoleGroup = { key: string; organization: string | null; roles: PublicExperience[] };
export function groupRoles(items: PublicExperience[]): RoleGroup[] {
  const groups: RoleGroup[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    const organization = item.is_redacted ? null : item.organization;
    if (last && organization && last.organization === organization) last.roles.push(item);
    else groups.push({ key: item.slug, organization, roles: [item] });
  }
  return groups;
}

/** How many published roles list each skill (computed and honest: no proficiency bars). */
export function skillUse(items: PublicExperience[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) for (const skill of item.skills) counts.set(skill.slug, (counts.get(skill.slug) ?? 0) + 1);
  return counts;
}
