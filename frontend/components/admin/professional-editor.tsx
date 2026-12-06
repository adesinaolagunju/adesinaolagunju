"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MediaLibrary } from "@/components/admin/media-library";
import { StatusChip } from "@/components/admin/status-chip";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { studioRequest } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime } from "@/lib/dates";

type Kind = "initiatives" | "programmes" | "teaching" | "speaking" | "media";
type Item = { id: number; revision: number; profile: number; title: string; slug: string; description: string;
  start_date: string | null; end_date: string | null; public_url: string; video_id: string;
  video_rights_approved: boolean; attachment_rights_approved: boolean; image: number | null; attachment: number | null;
  metric_label: string; metric_value: string; metric_verified: boolean; status: string;
  publish_at: string | null; stage?: string; launch_date?: string | null; duration_weeks?: number | null; areas?: string[];
  certificates?: string[]; location?: string; outlet?: string };
type Profile = { id: number; display_name: string };

const KINDS: Kind[] = ["initiatives", "programmes", "teaching", "speaking", "media"];
function parseKind(v: string | null): Kind { return KINDS.includes(v as Kind) ? (v as Kind) : "initiatives"; }

export function ProfessionalEditor() {
  const confirm = useConfirm();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const kind = parseKind(searchParams.get("tab"));
  function setKind(next: Kind) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }
  const [items, setItems] = useState<Item[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profile, setProfile] = useState(0);
  const [editing, setEditing] = useState<Item | null>(null);
  const [image, setImage] = useState<number | null>(null);
  const [attachment, setAttachment] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    try {
      const [data, persons] = await Promise.all([studioRequest<{ results: Item[] }>(`/api/studio/professional-${kind}`),
        studioRequest<{ results: Profile[] }>("/api/studio/profiles")]);
      setItems(data.results); setProfiles(persons.results); setProfile((id) => id || persons.results[0]?.id || 0);
      setError("");
    } catch { setError("Unable to load content."); }
  }, [kind]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  function select(item: Item | null) { setEditing(item); setImage(item?.image ?? null); setAttachment(item?.attachment ?? null); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const lines = (key: string) => value(key).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const payload: Record<string, unknown> = { profile, title: value("title"), slug: value("slug"), description: value("description"),
      start_date: value("start_date") || null, end_date: value("end_date") || null, public_url: value("public_url"),
      video_id: value("video_id"), video_rights_approved: form.has("video_rights_approved"),
      attachment_rights_approved: form.has("attachment_rights_approved"), image, attachment,
      metric_label: value("metric_label"), metric_value: value("metric_value"), metric_verified: form.has("metric_verified"),
      status: value("status"), publish_at: value("publish_at") ? new Date(value("publish_at")).toISOString() : null };
    if (kind === "initiatives") Object.assign(payload, { stage: value("stage") || "active" });
    if (kind === "programmes") Object.assign(payload, { launch_date: value("launch_date") || null,
      duration_weeks: value("duration_weeks") ? Number(value("duration_weeks")) : null, areas: lines("areas"), certificates: lines("certificates") });
    if (kind === "speaking") payload.location = value("location");
    if (kind === "media") payload.outlet = value("outlet");
    if (editing) payload.expected_revision = editing.revision;
    try {
      await studioRequest(`/api/studio/professional-${kind}${editing ? `/${editing.id}` : ""}`, editing ? "PATCH" : "POST", payload);
      element.reset(); select(null); setMessage("Saved."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save."); }
  }
  async function archive(item: Item) {
    if (!await confirm({ title: `Archive ${item.title}?`, confirmLabel: "Archive", destructive: true })) return;
    try { await studioRequest(`/api/studio/professional-${kind}/${item.id}`, "DELETE", { expected_revision: item.revision }); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to archive."); }
  }
  async function removePermanently(item: Item) {
    try {
      await studioRequest(`/api/studio/professional-${kind}/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      if (editing?.id === item.id) select(null);
      setMessage("Entry permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete permanently.");
      throw reason;
    }
  }
  return <div className="space-y-7"><h1 className="text-3xl font-semibold">Initiatives, teaching and speaking</h1>
    <p className="ds-muted">Published records become public when due. Do not add unverified claims or media without rights.</p>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <label className="ds-label">Content type<select className="ds-input" value={kind} onChange={(e) => { select(null); setKind(e.target.value as Kind); }}>
      <option value="initiatives">Initiatives</option><option value="programmes">Programmes</option><option value="teaching">Teaching resources</option>
      <option value="speaking">Speaking events</option><option value="media">Media appearances</option></select></label>
    <section className="ds-card"><h2 className="text-xl font-semibold">Entries</h2><ul className="mt-4 grid gap-3">{items.map((item) =>
      <li key={item.id} className="flex flex-wrap gap-3">{item.title} <StatusChip status={item.status} publishAt={item.publish_at} />
        <button className="ds-link" type="button" onClick={() => { setProfile(item.profile); select(item); }}>Edit</button>
        <button className="ds-link" type="button" onClick={() => void archive(item)}>Archive</button>
        <PermanentDeleteButton itemName={item.title} onDelete={() => removePermanently(item)} /></li>)}</ul></section>
    <section className="ds-card"><h2 className="text-xl font-semibold">{editing ? "Edit entry" : "New entry"}</h2>
      <form key={`${kind}-${editing?.id ?? "new"}`} onSubmit={save} className="mt-4 grid gap-4">
        <label className="ds-label">Profile<select className="ds-input" value={profile} disabled={!!editing} onChange={(e) => setProfile(Number(e.target.value))} required>
          <option value={0}>Choose profile</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label>
        {(["title", "slug", "public_url", "video_id", "metric_label", "metric_value"] as const).map((key) =>
          <label key={key} className="ds-label">{key.replaceAll("_", " ")}<input className="ds-input" name={key} defaultValue={editing?.[key] ?? ""} required={key === "title" || key === "slug"} /></label>)}
        <label className="ds-label">Description<textarea className="ds-input" name="description" defaultValue={editing?.description ?? ""} /></label>
        {(["start_date", "end_date"] as const).map((key) => <label key={key} className="ds-label">{key === "start_date" ? "Event or cohort start" : "Event or cohort end"}
          <input className="ds-input" type="date" name={key} defaultValue={editing?.[key] ?? ""} /></label>)}
        {kind === "initiatives" && <label className="ds-label">Stage<select className="ds-input" name="stage" defaultValue={editing?.stage ?? "active"}>
          <option value="active">Active</option><option value="experiment">Experiment</option><option value="future">Future</option></select></label>}
        {kind === "programmes" && <><label className="ds-label">Platform launch date<input className="ds-input" type="date" name="launch_date" defaultValue={editing?.launch_date ?? ""} /></label>
          <label className="ds-label">Duration in weeks<input className="ds-input" type="number" min="1" name="duration_weeks" defaultValue={editing?.duration_weeks ?? ""} /></label>
          <label className="ds-label">Areas, one per line<textarea className="ds-input" name="areas" defaultValue={editing?.areas?.join("\n") ?? ""} /></label>
          <label className="ds-label">Certificates, one per line<textarea className="ds-input" name="certificates" defaultValue={editing?.certificates?.join("\n") ?? ""} /></label></>}
        {kind === "speaking" && <label className="ds-label">Location<input className="ds-input" name="location" defaultValue={editing?.location ?? ""} /></label>}
        {kind === "media" && <label className="ds-label">Outlet<input className="ds-input" name="outlet" defaultValue={editing?.outlet ?? ""} /></label>}
        <div><MediaLibrary label="Choose image" dialogId="professional-image-title" onSelect={(asset) => setImage(asset.id)} /> Image asset: {image ?? "none"}
          {image && <button type="button" className="ds-link" onClick={() => setImage(null)}>Clear</button>}</div>
        <div><MediaLibrary label="Choose attachment" dialogId="professional-attachment-title" onSelect={(asset) => setAttachment(asset.id)} /> Attachment asset: {attachment ?? "none"}
          {attachment && <button type="button" className="ds-link" onClick={() => setAttachment(null)}>Clear</button>}</div>
        <label><input type="checkbox" name="video_rights_approved" defaultChecked={editing?.video_rights_approved} /> Video rights approved</label>
        <label><input type="checkbox" name="attachment_rights_approved" defaultChecked={editing?.attachment_rights_approved} /> Attachment rights approved</label>
        <label><input type="checkbox" name="metric_verified" defaultChecked={editing?.metric_verified} /> Metric verified</label>
        <label className="ds-label">Status<select name="status" className="ds-input" defaultValue={editing?.status ?? "draft"}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="ds-label">Schedule for later (optional)<input id="professional-publish-at" className="ds-input" type="datetime-local" name="publish_at" defaultValue={toLocalDateTime(editing?.publish_at ?? null)} /></label>
        <div><button type="button" className="ds-link" onClick={() => { const el = document.getElementById("professional-publish-at") as HTMLInputElement | null; if (el) el.value = nowLocalDateTime(); }}>Set publish time to now</button><span className="ds-muted text-sm"> — fill with current local time, then save.</span></div>
        <button className="ds-button ds-button-primary" disabled={!profile}>Save</button>
        {editing && <button type="button" className="ds-link" onClick={() => select(null)}>Cancel edit</button>}
      </form></section>
  </div>;
}
