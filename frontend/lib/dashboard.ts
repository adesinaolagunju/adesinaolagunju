/** Phase R8: pure helpers for Dashboard v2 (unit-tested in tests/unit/dashboard.test.ts). */

export type StrengthCheck = { key: string; label: string; weight: number; done: boolean; fix_url: string };
export type DashboardSummary = {
  profile: { id: number; display_name: string; status: string; revision: number; live: boolean } | null;
  content: { key: string; label: string; href: string; total: number; published: number }[];
  strength: { score: number; checks: StrengthCheck[] } | null;
  week: { views: number; views_previous: number; messages: number; unread: number };
};

type AttentionItem = { kind: string; id: number | null; title: string; reason_code: string; reason_text: string; fix_url: string };

/** Group titles for Needs attention, in the order shown. A reason the Studio does not know yet still shows. */
export const ATTENTION_TITLE: Record<string, { title: string; tone: "danger" | "warning" | "info" }> = {
  site_offline: { title: "Your site is offline", tone: "danger" },
  contact_delivery_failed: { title: "Contact notifications that failed", tone: "danger" },
  private_media_in_use: { title: "Private images in use", tone: "warning" },
  missing_cover: { title: "Missing cover images", tone: "warning" },
  missing_album_cover: { title: "Albums without a cover", tone: "warning" },
  missing_excerpt: { title: "Missing excerpts", tone: "warning" },
  missing_meta_description: { title: "Missing meta descriptions", tone: "warning" },
  missing_project_meta: { title: "Case studies without a search description", tone: "warning" },
  hidden_credential_link: { title: "Hidden credential links", tone: "info" },
  scheduled: { title: "Scheduled", tone: "info" },
};

export function attentionGroups<T extends AttentionItem>(items: T[]) {
  const known = Object.keys(ATTENTION_TITLE);
  const reasons = [...new Set(items.map((item) => item.reason_code))]
    .sort((a, b) => (known.indexOf(a) === -1 ? known.length : known.indexOf(a)) - (known.indexOf(b) === -1 ? known.length : known.indexOf(b)));
  return reasons.map((reason) => ({
    reason,
    title: ATTENTION_TITLE[reason]?.title ?? reason.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()),
    tone: ATTENTION_TITLE[reason]?.tone ?? "warning",
    items: items.filter((item) => item.reason_code === reason),
  }));
}

/** The undone checks worth the most, first. */
export function nextSteps(checks: StrengthCheck[], limit: number): StrengthCheck[] {
  return checks.filter((check) => !check.done).sort((a, b) => b.weight - a.weight).slice(0, limit);
}

/** "Good morning" before noon, "Good afternoon" until 6 pm, then "Good evening" (the browser's local time). */
export function greeting(date: Date): string {
  const hour = date.getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** This week against last week, as words: "+12% on last week". No comparison when last week had no views. */
export function weekTrend(current: number, previous: number): { direction: "up" | "down" | "flat"; text: string } {
  if (previous <= 0 || current === previous) return { direction: "flat", text: "" };
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return { direction: "flat", text: "" };
  return { direction: change > 0 ? "up" : "down", text: `${change > 0 ? "+" : ""}${change}% on last week` };
}
