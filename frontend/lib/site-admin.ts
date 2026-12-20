/**
 * Phase R11 part 2 (pure, unit-tested in tests/unit/site-admin.test.tsx): Settings › Site. The wording of each
 * profile's contents and of the SITE_PROFILE_SLUG notice.
 */
export type SiteProfileRow = {
  id: number; slug: string; display_name: string; status: string; revision: number; is_primary: boolean; live: boolean; updated_at: string;
  counts: Record<"jobs" | "credentials" | "case_studies" | "articles" | "photos" | "profile_sections", number>; total: number;
};
export type Delivery = {
  notification_email: string; environment_receiver: string; receiver_source: "studio" | "environment" | "none";
  sending_configured: boolean; sender: string; has_settings: boolean;
};
export type SiteState = { profiles: SiteProfileRow[]; delivery: Delivery; override: string | null; site_url: string | null };

const NAMES: [keyof SiteProfileRow["counts"], string, string][] = [
  ["jobs", "job", "jobs"], ["credentials", "credential", "credentials"], ["case_studies", "case study", "case studies"],
  ["articles", "article", "articles"], ["photos", "photo", "photos"], ["profile_sections", "profile section", "profile sections"],
];

export function contentSummary(row: SiteProfileRow): string {
  const parts = NAMES.filter(([key]) => row.counts[key] > 0).map(([key, one, many]) => `${row.counts[key]} ${row.counts[key] === 1 ? one : many}`);
  return parts.length ? parts.join(" · ") : "No content";
}

/**
 * What to say about SITE_PROFILE_SLUG: nothing when it is not set; a note when it names the primary profile; a
 * warning when it names another one (the site then shows that profile, not the primary one).
 */
export function overrideNotice(state: Pick<SiteState, "override" | "profiles">): { tone: "note" | "warn"; text: string; target: SiteProfileRow | null } | null {
  if (!state.override) return null;
  const primary = state.profiles.find((row) => row.is_primary) ?? null;
  const named = state.profiles.find((row) => row.slug === state.override) ?? null;
  if (primary && named?.id === primary.id) {
    return { tone: "note", target: null, text: `Your hosting settings also name this profile (SITE_PROFILE_SLUG = “${state.override}”). You can remove that setting: the site keeps showing the primary profile.` };
  }
  if (!named) {
    return { tone: "warn", target: null, text: `Your hosting settings name a profile that does not exist (SITE_PROFILE_SLUG = “${state.override}”), so your site shows nothing. Remove that setting, or correct it.` };
  }
  return { tone: "warn", target: named, text: `Your hosting settings name another profile (SITE_PROFILE_SLUG = “${state.override}”), so your site shows ${named.display_name}, not the primary profile. Make it primary, or remove that setting.` };
}

export function receiverText(delivery: Delivery): string {
  if (delivery.receiver_source === "studio") return `New messages are emailed to ${delivery.notification_email}.`;
  if (delivery.receiver_source === "environment") return `New messages are emailed to ${delivery.environment_receiver} (from your hosting settings).`;
  return "No address is set, so new messages are only kept in your Inbox.";
}
