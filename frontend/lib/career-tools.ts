/**
 * Phase R9 part 2 (pure, unit-tested in tests/unit/career-tools.test.ts): finding duplicate organisations, and the
 * plain words for how often an organisation or skill is used.
 */
export type OrgUsage = { experiences: number; education: number; credentials: number };
export type SkillUsage = { projects: number; experiences: number; credentials: number; services: number };
export type CareerUsage = { organizations: Record<string, OrgUsage>; skills: Record<string, SkillUsage> };

const EMPTY_ORG: OrgUsage = { experiences: 0, education: 0, credentials: 0 };
const EMPTY_SKILL: SkillUsage = { projects: 0, experiences: 0, credentials: 0, services: 0 };

export function orgUsage(usage: CareerUsage | null, id: number): OrgUsage {
  return usage?.organizations?.[String(id)] ?? EMPTY_ORG;
}
export function skillUsage(usage: CareerUsage | null, id: number): SkillUsage {
  return usage?.skills?.[String(id)] ?? EMPTY_SKILL;
}
export function totalUses(counts: OrgUsage | SkillUsage): number {
  return Object.values(counts).reduce((sum, value) => sum + value, 0);
}

function count(value: number, one: string, many: string): string | null {
  return value ? `${value} ${value === 1 ? one : many}` : null;
}

/** "2 jobs · 1 credential", or "Not used". */
export function describeOrgUsage(counts: OrgUsage): string {
  const parts = [count(counts.experiences, "job", "jobs"), count(counts.education, "education entry", "education entries"),
    count(counts.credentials, "credential", "credentials")].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Not used";
}

/** "Used in 4 projects, 3 roles", or "Not used yet". */
export function describeSkillUsage(counts: SkillUsage): string {
  const parts = [count(counts.projects, "project", "projects"), count(counts.experiences, "role", "roles"),
    count(counts.credentials, "credential", "credentials"), count(counts.services, "service", "services")].filter(Boolean);
  return parts.length ? `Used in ${parts.join(", ")}` : "Not used yet";
}

// Words that do not tell two organisations apart: legal forms and "the".
const NOISE = new Set(["the", "ltd", "limited", "inc", "incorporated", "llc", "llp", "plc", "co", "company", "corp", "corporation", "gmbh", "sa", "ag", "bv", "pty", "group"]);

/** The name reduced to what identifies it: lower case, no accents or punctuation, no legal form. */
export function orgKey(name: string): string {
  const words = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const kept = words.filter((word) => !NOISE.has(word));
  return (kept.length ? kept : words).join(" ");
}

/** True when two keys differ by at most one letter (a typo), for keys long enough for that to be meaningful. */
function nearlySame(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const [long, short] = a.length >= b.length ? [a, b] : [b, a];
  const shortRest = a.length === b.length ? short.slice(i + 1) : short.slice(i);
  return long.slice(i + 1) === shortRest;
}

/**
 * Groups of organisations that look like the same one ("Acme Ltd", "ACME Limited", "Acme"). Each group has two or
 * more members, and the groups are sorted by the first name.
 */
export function duplicateGroups<T extends { id: number; name: string }>(orgs: T[]): T[][] {
  const groups: { key: string; members: T[] }[] = [];
  for (const org of orgs) {
    const key = orgKey(org.name);
    if (!key) continue;
    const group = groups.find((entry) => nearlySame(entry.key, key));
    if (group) group.members.push(org); else groups.push({ key, members: [org] });
  }
  return groups.filter((group) => group.members.length > 1).map((group) => group.members)
    .sort((a, b) => a[0].name.localeCompare(b[0].name));
}

/**
 * The suggested one to keep in a merge: the most used, then a published one, then the one with a website, then the
 * oldest (lowest id).
 */
export function suggestKeep<T extends { id: number; status?: string; website?: string }>(orgs: T[], usage: CareerUsage | null): T {
  return [...orgs].sort((a, b) => totalUses(orgUsage(usage, b.id)) - totalUses(orgUsage(usage, a.id))
    || Number(b.status === "published") - Number(a.status === "published")
    || Number(Boolean(b.website)) - Number(Boolean(a.website))
    || a.id - b.id)[0];
}

/** What a merge will do, in one sentence for the confirmation. */
export function mergeSummary(keepName: string, others: { id: number }[], usage: CareerUsage | null): string {
  const moved = others.reduce((sum, org) => sum + totalUses(orgUsage(usage, org.id)), 0);
  const entries = moved === 1 ? "1 entry moves" : `${moved} entries move`;
  const removed = others.length === 1 ? "The other organisation is deleted" : `The other ${others.length} organisations are deleted`;
  return `${entries} to “${keepName}”. ${removed}. This cannot be undone.`;
}
