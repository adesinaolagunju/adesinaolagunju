import type { PublicationStatus } from "@/lib/content";
import { PUBLICATION_LABEL, publicationDisplay, type PublicationDisplay } from "@/lib/publication";

const styles: Record<PublicationDisplay, string> = {
  draft: "border-border text-muted",
  scheduled: "border-heading text-heading",
  live: "border-success text-success",
  archived: "border-warning text-warning",
};

/** Shows one of Draft, Scheduled, Live or Archived. `publishAt` is needed to tell Scheduled from Live. */
export function StatusChip({ status, publishAt }: { status: PublicationStatus | string; publishAt?: string | null }) {
  const display = publicationDisplay({ status, publish_at: publishAt ?? null });
  return <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${styles[display]}`}>{PUBLICATION_LABEL[display]}</span>;
}
