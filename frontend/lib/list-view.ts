/** Phase R8 part 2: pure helpers for the shared Studio list (components/admin/ui/list-view.tsx). */
import { publicationDisplay, type PublicationDisplay } from "@/lib/publication";

export type ListSort = "updated" | "title" | "status";
export type ListStatusFilter = "" | PublicationDisplay;
export type ListFilterOption = { value: string; label: string };
/** An extra filter shown as a menu (Topic, Category, Featured …). `values` lists the option values an item matches. */
export type ListFilter<T> = { id: string; label: string; options: ListFilterOption[]; values: (item: T) => string[] };

type Filterable = { title: string; status: string; publishAt?: string | null; updated: string; meta?: string };

const STATUS_ORDER: Record<PublicationDisplay, number> = { live: 0, scheduled: 1, draft: 2, archived: 3 };

export function displayOf(item: Filterable, now: number): PublicationDisplay {
  return publicationDisplay({ status: item.status, publish_at: item.publishAt ?? null }, now);
}

/** How many items there are per status, for the chips ("Live 3"). */
export function statusCounts(items: Filterable[], now: number): Record<PublicationDisplay, number> {
  const counts: Record<PublicationDisplay, number> = { live: 0, scheduled: 0, draft: 0, archived: 0 };
  for (const item of items) counts[displayOf(item, now)] += 1;
  return counts;
}

/**
 * Search (every word must appear in the title or the meta line), the status chip, the extra filters (all must match;
 * an empty value means "any"), then the sort.
 */
export function filterAndSort<T extends Filterable>(items: T[], options: {
  query: string; status: ListStatusFilter; sort: ListSort; filters?: ListFilter<T>[]; chosen?: Record<string, string>; now: number;
}): T[] {
  const words = options.query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = items.filter((item) => {
    if (options.status && displayOf(item, options.now) !== options.status) return false;
    const haystack = `${item.title} ${item.meta ?? ""}`.toLowerCase();
    if (!words.every((word) => haystack.includes(word))) return false;
    return (options.filters ?? []).every((filter) => {
      const wanted = options.chosen?.[filter.id];
      return !wanted || filter.values(item).includes(wanted);
    });
  });
  const byTitle = (a: T, b: T) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  return rows.sort((a, b) => {
    if (options.sort === "title") return byTitle(a, b);
    if (options.sort === "status") return STATUS_ORDER[displayOf(a, options.now)] - STATUS_ORDER[displayOf(b, options.now)] || byTitle(a, b);
    return b.updated.localeCompare(a.updated);
  });
}

/** "12 Mar 2026" from an ISO time; empty when there is none. */
export function shortDate(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
