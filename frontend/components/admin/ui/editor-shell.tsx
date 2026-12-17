"use client";

import { useContext, useEffect, useState, type ReactNode } from "react";
import { StatusChip } from "@/components/admin/status-chip";
import type { PublicationStatus } from "@/lib/content";
import { BusyButton } from "./busy-button";
import { InDialogContext } from "./form-dialog";

let leavingAfterSave = false;
/** Call just before leaving the page after a successful save, so the unsaved-changes warning is not shown. */
export function leaveWithoutWarning() { leavingAfterSave = true; }

/** Warns before the tab closes while there are unsaved changes. In-app navigation is guarded by the shell. */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => { if (leavingAfterSave) return; event.preventDefault(); event.returnValue = ""; };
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
  const inDialog = useContext(InDialogContext);
  const [when, setWhen] = useState("");
  // Which button was pressed, so only that button shows progress. A spinner needs both this and `busy`, so a stale value is harmless.
  const [pressed, setPressed] = useState<"draft" | "publish" | "unpublish" | "schedule" | null>(null);
  const press = (name: "draft" | "publish" | "unpublish" | "schedule", run: () => void) => () => { setPressed(name); run(); };
  const published = live || status === "published" || status === "scheduled";
  const state = <div className="flex flex-wrap items-center gap-3"><StatusChip status={status} publishAt={publishAt} />
    {dirty && <span role="status" className="ds-muted text-sm">Unsaved changes</span>}</div>;
  // A published or scheduled item saves through "Update" (it keeps its status); a draft has "Save draft" and "Publish".
  const draft = !published && <BusyButton className="ds-button ds-button-secondary" busy={busy && pressed === "draft"} busyText="Saving…" disabled={busy} onClick={press("draft", actions.saveDraft)}>Save draft</BusyButton>;
  const publish = <BusyButton className="ds-button ds-button-primary" busy={busy && pressed === "publish"} busyText={published ? "Updating…" : "Publishing…"} disabled={busy}
    onClick={press("publish", actions.publish)}>{published ? "Update" : "Publish"}</BusyButton>;
  const unpublish = published && actions.unpublish && <BusyButton className="ds-button ds-button-secondary" busy={busy && pressed === "unpublish"} busyText="Unpublishing…" disabled={busy}
    onClick={press("unpublish", actions.unpublish)}>Unpublish</BusyButton>;
  const schedule = actions.schedule && <details className="relative">
    <summary className="ds-button ds-button-secondary cursor-pointer">Schedule…</summary>
    <div className={`absolute z-20 grid w-72 gap-3 rounded-lg border bg-[color:var(--background)] p-4 shadow ${inDialog ? "right-0 bottom-full mb-2" : "left-0 mt-2"}`}>
      <label className="ds-label" htmlFor="schedule-when">Publish at</label>
      <input id="schedule-when" type="datetime-local" className="ds-input" value={when} onChange={(event) => setWhen(event.target.value)} />
      <BusyButton className="ds-button ds-button-primary" busy={busy && pressed === "schedule"} busyText="Scheduling…" disabled={!when || busy}
        onClick={press("schedule", () => actions.schedule?.(when))}>Schedule</BusyButton>
    </div>
  </details>;
  const preview = actions.preview && <button type="button" className="ds-button ds-button-secondary" onClick={actions.preview}>Preview</button>;
  const view = actions.viewOnSite && live && <a className="ds-link studio-dialog-start text-sm" href={actions.viewOnSite} target="_blank" rel="noopener noreferrer">View on site</a>;

  // In a popup the popup supplies the title, and the actions sit in its footer with the main one last.
  // (A flex column, not a grid: a sticky footer cannot move inside its own grid row.)
  if (inDialog) return <div className="flex flex-col gap-5">
    {state}
    {children}
    <div role="toolbar" aria-label="Editor actions" className="studio-dialog-actions">{view}{unpublish}{draft}{schedule}{preview}{publish}</div>
  </div>;
  return <div className="grid gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">{title}</h1><div className="mt-3">{state}</div></div>
    </header>
    <div role="toolbar" aria-label="Editor actions" className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-[color:var(--background)] py-3">
      {draft}{publish}{unpublish}{schedule}{preview}{view}
    </div>
    {children}
  </div>;
}
