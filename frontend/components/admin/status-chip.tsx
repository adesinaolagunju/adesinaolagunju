import type { PublicationStatus } from "@/lib/content";
import { PUBLICATION_LABEL, publicationDisplay, type PublicationDisplay } from "@/lib/publication";

const styles: Record<PublicationDisplay, string> = {
  draft: "border-slate-400 text-slate-700 dark:text-slate-200",
  scheduled: "border-sky-600 text-sky-800 dark:text-sky-300",
  live: "border-green-600 text-green-700 dark:text-green-300",
  archived: "border-amber-600 text-amber-800 dark:text-amber-300",
};

/** Shows one of Draft, Scheduled, Live or Archived. `publishAt` is needed to tell Scheduled from Live. */
export function StatusChip({ status, publishAt }: { status: PublicationStatus | string; publishAt?: string | null }) {
  const display = publicationDisplay({ status, publish_at: publishAt ?? null });
  return <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${styles[display]}`}>{PUBLICATION_LABEL[display]}</span>;
}
