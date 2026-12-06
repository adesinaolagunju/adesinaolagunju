import type { PublicationStatus } from "@/lib/content";

/** What the owner sees: Draft, Scheduled (published, time in the future), Live (published and due), Archived. */
export type PublicationDisplay = "draft" | "scheduled" | "live" | "archived";

export function publicationDisplay(
  item: { status: string; publish_at?: string | null },
  now: number = Date.now(),
): PublicationDisplay {
  if (item.status === "archived") return "archived";
  if (item.status !== "published") return "draft";
  if (item.publish_at && Date.parse(item.publish_at) > now) return "scheduled";
  return "live";
}

export const PUBLICATION_LABEL: Record<PublicationDisplay, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  live: "Live",
  archived: "Archived",
};

/** Schedule input value: an empty field publishes now (the server stamps the time). */
export function scheduleHelp(): string {
  return "Leave empty to publish now. Pick a later time to schedule it.";
}

export type { PublicationStatus };
