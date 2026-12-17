"use client";

import { useEffect, useMemo, useState } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { studioRequest } from "@/lib/studio-client";

/** Tells the studio shell to refresh the unread badge. */
export const INBOX_CHANGED = "studio:inbox-changed";
/** Labels for the six original types; the list from the Studio (with any added types) is used once loaded. */
export const ENQUIRY_LABELS: Record<string, string> = {
  web_project: "Web project", mobile_app: "Mobile app", job: "Job", collaboration: "Collaboration",
  teaching_speaking: "Teaching or speaking", other: "Other",
};
type Filter = "unread" | "all" | "archived";
export type Message = { id: number; name: string; email: string; subject: string; enquiry_type: string; message: string;
  status: "unread" | "read" | "archived"; delivery_state: string; created_at: string };

function notifyShell() { window.dispatchEvent(new Event(INBOX_CHANGED)); }

export function InboxPage() {
  return <ConfirmProvider><InboxBody /></ConfirmProvider>;
}

function InboxBody() {
  const confirm = useConfirm();
  const [items, setItems] = useState<Message[] | null>(null);
  const [filter, setFilter] = useState<Filter>("unread");
  const [enquiry, setEnquiry] = useState("");
  const [labels, setLabels] = useState<Record<string, string>>(ENQUIRY_LABELS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const jobs = useBusyAction();

  async function load() {
    try {
      const data = await studioRequest<{ results: Message[] }>("/api/studio/contact-messages");
      setItems(data.results); setError("");
    } catch { setError("Unable to load the inbox. Check your connection and retry."); }
  }
  useEffect(() => {
    let active = true;
    studioRequest<{ results: Message[] }>("/api/studio/contact-messages")
      .then((data) => { if (active) { setItems(data.results); setError(""); } })
      .catch(() => { if (active) setError("Unable to load the inbox. Check your connection and retry."); });
    // The enquiry types, including any added in the Studio. The built-in labels stay if this fails.
    studioRequest<{ results: { value: string; label: string }[] }>("/api/studio/editorial-enquiry-types")
      .then((data) => { if (active && data.results.length) setLabels(Object.fromEntries(data.results.map((item) => [item.value, item.label]))); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const visible = useMemo(() => (items ?? []).filter((item) => {
    const byStatus = filter === "unread" ? item.status === "unread" : filter === "archived" ? item.status === "archived" : item.status !== "archived";
    return byStatus && (!enquiry || item.enquiry_type === enquiry);
  }), [items, filter, enquiry]);
  const selected = items?.find((item) => item.id === selectedId) ?? null;

  // The key of each action is its success message, so only the button that was pressed shows progress.
  async function change(item: Message, body: Record<string, unknown>, done: string) {
    await jobs.run(done, async () => {
      try {
        await studioRequest(`/api/studio/contact-messages/${item.id}`, "PATCH", body);
        setMessage(done); await load(); notifyShell();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update this message."); }
    });
  }
  async function open(item: Message) {
    setSelectedId(item.id); setMessage(""); setError("");
    if (item.status === "unread") await change(item, { status: "read" }, "Marked read.");
  }
  async function retry(item: Message) {
    await jobs.run("Notification retried.", async () => {
      try {
        await studioRequest(`/api/studio/contact-messages/${item.id}?operation=retry`, "POST", {});
        setMessage("Notification retried."); await load(); notifyShell();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to retry the notification."); }
    });
  }
  async function remove(item: Message) {
    if (!await confirm({ title: "Permanently delete this message? This cannot be undone.", confirmLabel: "Delete", destructive: true })) return;
    await jobs.run("Message deleted.", async () => {
      try {
        await studioRequest(`/api/studio/contact-messages/${item.id}`, "DELETE", { confirm: true });
        setSelectedId(null); setMessage("Message deleted."); await load(); notifyShell();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete this message."); }
    });
  }

  if (items === null && !error) return <p role="status">Loading the inbox…</p>;
  const counts = { unread: (items ?? []).filter((item) => item.status === "unread").length };

  return <div className="grid gap-7">
    <header><h1 className="text-3xl font-semibold">Inbox</h1>
      <p className="ds-muted mt-2">Private messages, visible only to you. {counts.unread} unread.</p></header>
    {error && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}
    <div className="flex flex-wrap items-end gap-4">
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {([["unread", "Unread"], ["all", "All"], ["archived", "Archived"]] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} className={filter === key ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"}
            onClick={() => setFilter(key)}>{label}</button>))}
      </div>
      <label className="ds-label">Enquiry type<select className="ds-input" value={enquiry} onChange={(event) => setEnquiry(event.target.value)}>
        <option value="">All types</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className="ds-card" aria-label="Messages">
        {visible.length === 0 ? <p className="ds-muted">No messages here.</p> :
          <ul className="grid gap-2">{visible.map((item) => <li key={item.id}>
            <button type="button" aria-current={selectedId === item.id ? "true" : undefined} onClick={() => void open(item)}
              className="grid w-full gap-1 rounded-lg border border-[color:var(--border)] p-3 text-left">
              <span className="flex items-center gap-2">{item.status === "unread" && <span className="h-2 w-2 rounded-full bg-sky-700" aria-hidden="true" />}
                <span className={item.status === "unread" ? "font-semibold" : ""}>{item.subject}</span></span>
              <span className="ds-muted text-xs">{item.name} · {labels[item.enquiry_type] ?? item.enquiry_type}</span>
            </button>
          </li>)}</ul>}
      </section>
      <section className="ds-card" aria-label="Message">
        {!selected ? <p className="ds-muted">Choose a message to read it here.</p> :
          <article className="grid gap-4">
            <div><p className="ds-muted text-sm">Enquiry: {labels[selected.enquiry_type] ?? selected.enquiry_type}</p>
              <h2 className="text-2xl font-semibold">{selected.subject}</h2>
              <p className="ds-muted mt-2">{selected.name} · {selected.email} · {new Date(selected.created_at).toLocaleString()}</p></div>
            <p className="whitespace-pre-wrap">{selected.message}</p>
            <p className="ds-muted text-sm">Status: {selected.status} · Notification: {selected.delivery_state}</p>
            <div className="flex flex-wrap gap-3">
              <a className="ds-button ds-button-primary" href={`mailto:${selected.email}?subject=${encodeURIComponent(`Re: ${selected.subject}`)}`}>Reply by email</a>
              {selected.status === "unread" ? <BusyButton className="ds-button ds-button-secondary" busy={jobs.pending === "Marked read."} busyText="Saving…" disabled={jobs.busy} onClick={() => void change(selected, { status: "read" }, "Marked read.")}>Mark read</BusyButton>
                : selected.status === "read" ? <BusyButton className="ds-button ds-button-secondary" busy={jobs.pending === "Marked unread."} busyText="Saving…" disabled={jobs.busy} onClick={() => void change(selected, { status: "unread" }, "Marked unread.")}>Mark unread</BusyButton> : null}
              {selected.status !== "archived" ? <BusyButton className="ds-button ds-button-secondary" busy={jobs.pending === "Archived."} busyText="Archiving…" disabled={jobs.busy} onClick={() => void change(selected, { status: "archived" }, "Archived.")}>Archive</BusyButton>
                : <BusyButton className="ds-button ds-button-secondary" busy={jobs.pending === "Restored."} busyText="Restoring…" disabled={jobs.busy} onClick={() => void change(selected, { status: "read" }, "Restored.")}>Restore</BusyButton>}
              {selected.delivery_state === "failed" && <BusyButton className="ds-button ds-button-secondary" busy={jobs.pending === "Notification retried."} busyText="Retrying…" disabled={jobs.busy} onClick={() => void retry(selected)}>Retry notification</BusyButton>}
              <BusyButton className="ds-link" busy={jobs.pending === "Message deleted."} busyText="Deleting…" disabled={jobs.busy} onClick={() => void remove(selected)}>Delete permanently</BusyButton>
            </div>
          </article>}
      </section>
    </div>
  </div>;
}
