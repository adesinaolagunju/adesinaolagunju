/**
 * Phase R9 part 3 (pure, unit-tested in tests/unit/timeline.test.ts): the Studio timeline editor. Milestones read
 * oldest first, by date; undated ones follow in their saved order.
 */
export type Milestone = { id: number; position: number; date_precision?: string; year?: number | null; month?: number | null; day?: number | null };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function dateKey(item: Milestone): number | null {
  if (!item.date_precision || !item.year) return null;
  return item.year * 10000 + (item.month ?? 0) * 100 + (item.day ?? 0);
}

export function timelineOrder<T extends Milestone>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ka = dateKey(a), kb = dateKey(b);
    if (ka !== null && kb !== null) return ka - kb || a.position - b.position || a.id - b.id;
    if (ka !== null) return -1;
    if (kb !== null) return 1;
    return a.position - b.position || a.id - b.id;
  });
}

/** "2019", "March 2019" or "4 March 2019"; "No date" when there is none. */
export function milestoneDate(item: Milestone): string {
  if (!item.date_precision || !item.year) return "No date";
  if (item.date_precision === "year" || !item.month) return String(item.year);
  if (item.date_precision === "month" || !item.day) return `${MONTHS[item.month - 1]} ${item.year}`;
  return `${item.day} ${MONTHS[item.month - 1]} ${item.year}`;
}

/**
 * The year to suggest for a milestone added between two others: the middle year when there is a gap, else the earlier
 * one's year. After the last one: the current year (or the last year when that is later). Before the first: its year.
 */
export function yearBetween(before: Milestone | null, after: Milestone | null, thisYear = new Date().getFullYear()): number | null {
  const a = before?.date_precision ? before.year ?? null : null;
  const b = after?.date_precision ? after.year ?? null : null;
  if (a !== null && b !== null) return b - a > 1 ? Math.floor((a + b) / 2) : a;
  if (a !== null) return Math.max(a, thisYear);
  if (b !== null) return b;
  return null;
}
