"use client";

import { useEffect, useState, type ReactNode } from "react";
import { StatusChip } from "@/components/admin/status-chip";
import type { PublicationStatus } from "@/lib/content";

/** Warns before the tab closes while there are unsaved changes. In-app navigation is guarded by the shell. */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}

export type EditorActions = {
  saveDraft: () => void;
  publish: () => void;
  unpublish?: () => void;
  /** Receives a local date-time string from the schedule control (YYYY-MM-DDTHH:mm). */
  schedule?: (localDateTime: string) => void;
  preview?: () => void;
  viewOnSite?: string | null;
};

/**
 * The editor frame: page title, status, and a sticky action bar. "Publish" becomes "Update" when the item is
 * live. The schedule control sets a future publish time. Unsaved changes are announced in the bar.
 */
export function EditorShell({ title, status, publishAt, live = status === "published", dirty, busy = false, actions, children }: {
  title: string;
  status: PublicationStatus | "scheduled" | "live" | string;
  publishAt?: string | null;
  /** True when the item is publicly visible now. The caller decides (it knows the current time). */
  live?: boolean;
  dirty: boolean;
  busy?: boolean;
  actions: EditorActions;
  children: ReactNode;
}) {
  useUnsavedGuard(dirty);
  const [when, setWhen] = useState("");
  const published = live || status === "published" || status === "scheduled";
  return <div className="grid gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">{title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3"><StatusChip status={status} publishAt={publishAt} />
          {dirty && <span role="status" className="ds-muted text-sm">Unsaved changes</span>}</div></div>
    </header>
    <div role="toolbar" aria-label="Editor actions" className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-[color:var(--background)] py-3">
      {/* A published or scheduled item saves through "Update" (it keeps its status); a draft has "Save draft" and "Publish". */}
      {!published && <button type="button" className="ds-button ds-button-secondary" disabled={busy} onClick={actions.saveDraft}>Save draft</button>}
      <button type="button" className="ds-button ds-button-primary" disabled={busy} onClick={actions.publish}>{published ? "Update" : "Publish"}</button>
      {published && actions.unpublish && <button type="button" className="ds-button ds-button-secondary" disabled={busy} onClick={actions.unpublish}>Unpublish</button>}
      {actions.schedule && <details className="relative">
        <summary className="ds-button ds-button-secondary cursor-pointer">Schedule…</summary>
        <div className="absolute left-0 z-20 mt-2 grid w-72 gap-3 rounded-lg border bg-[color:var(--background)] p-4 shadow">
          <label className="ds-label" htmlFor="schedule-when">Publish at</label>
          <input id="schedule-when" type="datetime-local" className="ds-input" value={when} onChange={(event) => setWhen(event.target.value)} />
          <button type="button" className="ds-button ds-button-primary" disabled={!when || busy} onClick={() => actions.schedule?.(when)}>Schedule</button>
        </div>
      </details>}
      {actions.preview && <button type="button" className="ds-button ds-button-secondary" onClick={actions.preview}>Preview</button>}
      {actions.viewOnSite && live && <a className="ds-link text-sm" href={actions.viewOnSite} target="_blank" rel="noopener noreferrer">View on site</a>}
    </div>
    {children}
  </div>;
}
