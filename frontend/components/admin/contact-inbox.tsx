"use client";
import { useCallback, useEffect, useState } from "react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { studioRequest } from "@/lib/studio-client";

const ENQUIRY_LABELS: Record<string, string> = {
  web_project: "Web project", mobile_app: "Mobile app", job: "Job", collaboration: "Collaboration",
  teaching_speaking: "Teaching or speaking", other: "Other",
};

type Message = { id: number; name: string; email: string; subject: string; enquiry_type: string; message: string; status: string;
  delivery_state: string; created_at: string };
export function ContactInbox() {
  const confirm = useConfirm();
  const [items, setItems] = useState<Message[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const load = useCallback(async () => {
    try { const data = await studioRequest<{ results: Message[] }>("/api/studio/contact-messages"); setItems(data.results); setError(""); }
    catch { setError("Unable to load inbox."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  async function action(item: Message, operation: "read" | "archived" | "delete" | "retry") {
    if (operation === "delete" && !await confirm({ title: "Permanently delete this message? This cannot be undone.", confirmLabel: "Delete", destructive: true })) return;
    try {
      const path = `/api/studio/contact-messages/${item.id}`;
      if (operation === "retry") await studioRequest(`${path}?operation=retry`, "POST", {});
      else if (operation === "delete") await studioRequest(path, "DELETE", { confirm: true });
      else await studioRequest(path, "PATCH", { status: operation });
      setStatus("Inbox updated."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update inbox."); }
  }
  return <div className="space-y-7"><h1 className="text-3xl font-semibold">Contact inbox</h1>
    <p className="ds-muted">Private messages are visible only to authorized administrators.</p>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    {!items.length && <p>No messages.</p>}
    <ul className="grid gap-4">{items.map((item) => <li key={item.id} className="ds-card">
      <p className="ds-muted text-sm">Enquiry: {ENQUIRY_LABELS[item.enquiry_type] ?? item.enquiry_type}</p>
      <h2 className="text-xl font-semibold">{item.subject}</h2>
      <p className="ds-muted mt-2">{item.name} · {item.email} · {new Date(item.created_at).toLocaleString()}</p>
      <p className="whitespace-pre-wrap mt-4">{item.message}</p><p className="ds-muted mt-3">Status: {item.status} · Notification: {item.delivery_state}</p>
      <div className="flex flex-wrap gap-3 mt-4"><button className="ds-button ds-button-secondary" onClick={() => void action(item, "read")}>Mark read</button>
        <button className="ds-button ds-button-secondary" onClick={() => void action(item, "archived")}>Archive</button>
        <button className="ds-button ds-button-secondary" onClick={() => void action(item, "retry")}>Retry notification</button>
        <button className="ds-button ds-button-secondary" onClick={() => void action(item, "delete")}>Delete</button></div>
    </li>)}</ul>
  </div>;
}
