import type { PublicationStatus } from "@/lib/content";

const styles: Record<PublicationStatus, string> = {
  draft: "border-slate-400 text-slate-700 dark:text-slate-200",
  published: "border-green-600 text-green-700 dark:text-green-300",
  archived: "border-amber-600 text-amber-800 dark:text-amber-300",
};

export function StatusChip({ status }: { status: PublicationStatus }) {
  return <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize ${styles[status]}`}>{status}</span>;
}
