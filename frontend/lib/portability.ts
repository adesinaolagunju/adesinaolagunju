/**
 * Phase R11 part 1 (pure parts unit-tested in tests/unit/portability.test.ts): Settings › Import & export.
 * The backend reads the file (core/portability.py); this module groups its items for the review table, chooses what
 * is ticked at first (new items only), and words the summary.
 */
export type ImportKind = "job" | "education" | "skill" | "credential" | "award" | "language";
export type ImportItem = { key: string; kind: ImportKind; title: string; detail: string; state: "new" | "duplicate" | "problem"; note: string; data: Record<string, unknown> };
export type ImportPreview = { source: string; items: ImportItem[] };
export type ImportResult = { created: Record<ImportKind, number>; organizations_created: number };

export const IMPORT_ACCEPT = ".json,.zip,.csv,application/json,application/zip,text/csv";
export const IMPORT_MAX_BYTES = 8 * 1024 * 1024;

export const KIND_LABELS: Record<ImportKind, { plural: string; singular: string; href: string }> = {
  job: { plural: "Jobs", singular: "job", href: "/admin/experience?tab=jobs" },
  education: { plural: "Education", singular: "education entry", href: "/admin/experience?tab=education" },
  skill: { plural: "Skills", singular: "skill", href: "/admin/experience?tab=skills" },
  credential: { plural: "Credentials", singular: "credential", href: "/admin/experience?tab=credentials" },
  award: { plural: "Awards", singular: "award", href: "/admin/more?tab=awards" },
  language: { plural: "Languages", singular: "language", href: "/admin/more?tab=languages" },
};
export const KIND_ORDER: ImportKind[] = ["job", "education", "skill", "credential", "award", "language"];

export function groupItems(items: ImportItem[]): { kind: ImportKind; items: ImportItem[] }[] {
  return KIND_ORDER.map((kind) => ({ kind, items: items.filter((item) => item.kind === kind) })).filter((group) => group.items.length > 0);
}

/** New items start ticked; duplicates can be ticked by hand; items with a problem cannot be imported. */
export function initialSelection(items: ImportItem[]): Set<string> {
  return new Set(items.filter((item) => item.state === "new").map((item) => item.key));
}

export function previewSummary(items: ImportItem[]): string {
  const count = (state: ImportItem["state"]) => items.filter((item) => item.state === state).length;
  const parts = [`${count("new")} new`];
  if (count("duplicate")) parts.push(`${count("duplicate")} already in your Studio`);
  if (count("problem")) parts.push(`${count("problem")} cannot be imported`);
  return `${items.length} item${items.length === 1 ? "" : "s"} found: ${parts.join(", ")}.`;
}

export function resultSummary(result: ImportResult): string {
  const made = KIND_ORDER.filter((kind) => result.created[kind]).map((kind) => {
    const n = result.created[kind];
    const label = KIND_LABELS[kind];
    return `${n} ${n === 1 ? label.singular : kind === "education" ? "education entries" : `${label.singular}s`}`;
  });
  const orgs = result.organizations_created ? ` ${result.organizations_created} new organisation${result.organizations_created === 1 ? "" : "s"} added.` : "";
  return `Imported as private drafts: ${made.join(", ") || "nothing"}.${orgs}`;
}

/** Problems with the chosen file before anything is sent, or "". */
export function fileProblem(file: File): string {
  if (!/\.(json|zip|csv)$/i.test(file.name)) return "Use a JSON Resume file (.json) or your LinkedIn data export (.zip, or one of its .csv files).";
  if (file.size > IMPORT_MAX_BYTES) return "The file is larger than 8 MB.";
  if (file.size === 0) return "The file is empty.";
  return "";
}

/** Sends the file to be read. Nothing is saved yet. */
export async function previewImport(file: File, profile: number): Promise<ImportPreview> {
  const csrf = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!csrf.ok) throw new Error("Your session has ended. Sign in again.");
  const token = (await csrf.json()).token as string;
  const body = new FormData();
  body.set("profile", String(profile));
  body.set("file", file);
  const response = await fetch("/api/studio/import/preview", { method: "POST", headers: { "X-CSRF-Token": token }, body });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data && typeof data === "object" && "error" in data && typeof data.error === "string" ? data.error : "The file could not be read.";
    throw new Error(response.status === 401 ? "Your session has ended. Sign in again." : message);
  }
  if (!data || typeof data !== "object" || !("items" in data) || !Array.isArray(data.items)) throw new Error("The file could not be read.");
  return data as ImportPreview;
}

export function exportHref(profile: number, kind: "all" | "resume", messages = false): string {
  return `/api/studio/export?profile=${profile}&kind=${kind}${kind === "all" && messages ? "&messages=1" : ""}`;
}
