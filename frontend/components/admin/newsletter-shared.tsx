"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { studioRequest } from "@/lib/studio-client";

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-GB", withTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" }).format(date);
}

const TONES: Record<string, string> = {
  confirmed: "green", accepted: "green", sent: "green", completed: "green", active: "green",
  available: "green", ready: "green", true: "green",
  pending: "amber", processing: "amber", retry_scheduled: "amber", paused: "amber",
  uncertain: "amber", warning: "amber", draft: "neutral", skipped: "neutral",
  archived: "neutral", cancelled: "red", failed: "red", unsubscribed: "red",
  suppressed: "red", disabled: "red", false: "red", sending: "blue",
};

export function StatusPill({ value, children }: { value: string; children?: ReactNode }) {
  return <span className={`news-pill news-pill--${TONES[value] ?? "neutral"}`}>{children ?? value}</span>;
}

export function WorkspaceHeader({ eyebrow, title, description, actions }: {
  eyebrow: string; title: string; description: string; actions?: ReactNode;
}) {
  return <header className="news-header">
    <div><p className="news-eyebrow">{eyebrow}</p><h1>{title}</h1><p className="ds-muted">{description}</p></div>
    {actions && <div className="news-header-actions">{actions}</div>}
  </header>;
}

export function ErrorBanner({ children }: { children: ReactNode }) {
  return <p className="news-notice news-notice--error" role="alert">{children}</p>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="news-empty">{children}</div>;
}

export function LoadingState({ label = "Loading newsletter data" }: { label?: string }) {
  return <div className="news-skeletons" role="status" aria-live="polite">
    <span className="sr-only">{label}, please wait.</span>
    {[0, 1, 2, 3].map((item) => <div key={item} className="ds-card news-skeleton-card">
      <span className="ds-skeleton news-skeleton-line news-skeleton-line--short" />
      <span className="ds-skeleton news-skeleton-line" />
    </div>)}
  </div>;
}

export function Pagination({ page, pages, count, label, onChange }: {
  page: number; pages: number; count: number; label: string; onChange: (page: number) => void;
}) {
  return <nav className="news-pagination" aria-label={label}>
    <button type="button" className="ds-button ds-button-secondary" disabled={page <= 1}
      onClick={() => onChange(page - 1)}>Previous</button>
    <span>{count.toLocaleString()} results · Page {page} of {Math.max(1, pages)}</span>
    <button type="button" className="ds-button ds-button-secondary" disabled={page >= pages}
      onClick={() => onChange(page + 1)}>Next</button>
  </nav>;
}

export function ProgressMeter({ accepted, total, label }: { accepted: number; total: number; label: string }) {
  const percent = total > 0 ? Math.min(100, Math.round((accepted / total) * 100)) : 0;
  return <div className="news-progress">
    <div className="news-progress-track" role="img" aria-label={`${label}: ${accepted} of ${total}, ${percent}%`}>
      <span style={{ width: `${percent}%` }} />
    </div>
    <span className="ds-muted">{percent}%</span>
  </div>;
}

export function ConfirmDialog({ open, title, description, confirmLabel = "Confirm", destructive = false,
  busy = false, onConfirm, onClose }: {
  open: boolean; title: string; description: string; confirmLabel?: string; destructive?: boolean;
  busy?: boolean; onConfirm: () => void | boolean | Promise<void | boolean>; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  const [working, setWorking] = useState(false);
  const heading = useId();
  const details = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      restore.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      element.showModal();
    }
    if (!open && element.open) element.close();
  }, [open]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const handleClose = () => restore.current?.focus();
    element.addEventListener("close", handleClose);
    return () => element.removeEventListener("close", handleClose);
  }, []);
  async function confirm() {
    setWorking(true);
    try {
      const result = await onConfirm();
      if (result !== false) onClose();
    } finally { setWorking(false); }
  }
  return <dialog ref={dialog} className="news-dialog" aria-labelledby={heading} aria-describedby={details}
    onCancel={(event) => { event.preventDefault(); if (!working && !busy) onClose(); }}>
    <h2 id={heading}>{title}</h2>
    <p id={details} className="ds-muted">{description}</p>
    <div className="news-dialog-actions">
      <button type="button" autoFocus className="ds-button ds-button-secondary" disabled={working || busy}
        onClick={onClose}>Cancel</button>
      <button type="button" className={`ds-button ${destructive ? "news-button-danger" : "ds-button-primary"}`}
        disabled={working || busy} onClick={() => void confirm()}>{working || busy ? "Working…" : confirmLabel}</button>
    </div>
  </dialog>;
}

export function DetailDrawer({ open, title, onClose, children }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  const heading = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      restore.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      element.showModal();
    }
    if (!open && element.open) element.close();
  }, [open]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const handleClose = () => restore.current?.focus();
    element.addEventListener("close", handleClose);
    return () => element.removeEventListener("close", handleClose);
  }, []);
  return <dialog ref={dialog} className="news-drawer" aria-labelledby={heading}
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="news-drawer-head"><h2 id={heading}>{title}</h2>
      <button type="button" autoFocus className="ds-button ds-button-secondary" onClick={onClose}>Close</button></div>
    <div className="news-drawer-body">{children}</div>
  </dialog>;
}

export function useNewsletterFetch<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!path) return;
    let active = true;
    // Fetching is an external-system synchronization; the loading flag must precede the request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    studioRequest<T>(path)
      .then((result) => { if (active) { setData(result); setError(""); } })
      .catch((caught: unknown) => {
        if (active) { setError(caught instanceof Error ? caught.message : "Unable to load newsletter data."); setData(null); }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, revision]);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  return { data: path ? data : null, error: path ? error : "", loading: path ? loading : false, reload, setData };
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="ds-link news-back-link" href={href}>← {children}</Link>;
}
