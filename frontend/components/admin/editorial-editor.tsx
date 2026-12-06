"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { nowLocalDateTime, toLocalDateTime } from "@/lib/dates";
import { StatusChip } from "@/components/admin/status-chip";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { studioRequest } from "@/lib/studio-client";

type Kind = "influences" | "services";
type Item = { id: number; profile: number; revision: number; name: string; slug: string; contribution: string;
  category: string; public_url: string; book_title?: string; book_url?: string; private_note?: string;
  enquiry_url?: string; available?: boolean; position: number; status: string; publish_at: string | null;
  deliverables?: string; technologies?: string; enquiry_type?: string; related_projects?: number[] };
type ProjectOption = { id: number; title: string; profile: number };
type Profile = { id: number; display_name: string };

const KINDS: Kind[] = ["influences", "services"];
function parseKind(v: string | null): Kind { return KINDS.includes(v as Kind) ? (v as Kind) : "influences"; }

export function EditorialEditor({ fixedKind }: { fixedKind?: Kind } = {}) {
  const confirm = useConfirm();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const kind = fixedKind ?? parseKind(searchParams.get("tab"));
  function setKind(next: Kind) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }
  const [items, setItems] = useState<Item[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profile, setProfile] = useState(0);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (kind !== "services" || !profile) { if (!cancelled) setProjects([]); return; }
      try {
        const result = await studioRequest<{ results: ProjectOption[] }>(`/api/studio/portfolio-projects?profile=${profile}`);
        if (!cancelled) setProjects(result.results.filter((item) => item.profile === profile));
      } catch { if (!cancelled) setProjects([]); }
    });
    return () => { cancelled = true; };
  }, [kind, profile]);
  const [editing, setEditing] = useState<Item | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    try {
      const [data, persons] = await Promise.all([studioRequest<{ results: Item[] }>(`/api/studio/editorial-${kind}`),
        studioRequest<{ results: Profile[] }>("/api/studio/profiles")]);
      setItems(data.results); setProfiles(persons.results); setProfile((id) => id || persons.results[0]?.id || 0);
      setError("");
    } catch { setError("Unable to load entries. Check your connection and permissions."); }
  }, [kind]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const payload: Record<string, unknown> = { profile, name: value("name"), slug: value("slug"), contribution: value("contribution"),
      category: value("category"), public_url: value("public_url"), position: Number(value("position") || 0),
      status: value("status"),
      publish_at: value("publish_at") ? new Date(value("publish_at")).toISOString() : null };
    if (kind === "influences") Object.assign(payload, { book_title: value("book_title"), book_url: value("book_url"), private_note: value("private_note") });
    else Object.assign(payload, { enquiry_url: value("enquiry_url"), available: form.has("available"),
      deliverables: value("deliverables"), technologies: value("technologies"), enquiry_type: value("enquiry_type") || "other",
      related_projects: form.getAll("related_projects").map((item) => Number(item)) });
    if (editing) payload.expected_revision = editing.revision;
    try {
      await studioRequest(`/api/studio/editorial-${kind}${editing ? `/${editing.id}` : ""}`, editing ? "PATCH" : "POST", payload);
      element.reset(); setEditing(null); setMessage("Saved."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save."); }
  }
  async function archive(item: Item) {
    if (!await confirm({ title: `Archive ${item.name}?`, confirmLabel: "Archive", destructive: true })) return;
    try { await studioRequest(`/api/studio/editorial-${kind}/${item.id}`, "DELETE", { expected_revision: item.revision }); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to archive."); }
  }
  async function removePermanently(item: Item) {
    try {
      await studioRequest(`/api/studio/editorial-${kind}/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      if (editing?.id === item.id) setEditing(null);
      setMessage("Entry permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete permanently.");
      throw reason;
    }
  }
  return <div className="space-y-7"><h1 className="text-3xl font-semibold">Influences and services</h1>
    <p className="ds-muted">Publish only confirmed details and offerings. Influence does not imply endorsement.</p>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {!fixedKind && <label className="ds-label">Content type<select className="ds-input" value={kind} onChange={(e) => { setEditing(null); setKind(e.target.value as Kind); }}>
      <option value="influences">Influences</option><option value="services">Services</option></select></label>}
    <section className="ds-card"><h2 className="text-xl font-semibold">Entries</h2><ul className="grid gap-3 mt-4">{items.map((item) =>
      <li key={item.id} className="flex flex-wrap gap-3">{item.name} <StatusChip status={item.status} publishAt={item.publish_at} />
        <button type="button" className="ds-link" onClick={() => { setProfile(item.profile); setEditing(item); }}>Edit</button>
        <button type="button" className="ds-link" onClick={() => void archive(item)}>Archive</button>
        <PermanentDeleteButton itemName={item.name} onDelete={() => removePermanently(item)} /></li>)}</ul></section>
    <section className="ds-card"><h2 className="text-xl font-semibold">{editing ? "Edit entry" : "New entry"}</h2>
      <form key={`${kind}-${editing?.id ?? "new"}`} onSubmit={save} className="mt-4 grid gap-4">
        <label className="ds-label">Profile<select className="ds-input" value={profile} disabled={!!editing} onChange={(e) => setProfile(Number(e.target.value))}>
          <option value={0}>Choose profile</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label>
        {(["name", "slug", "category", "public_url"] as const).map((key) => <label key={key} className="ds-label">
          {key.replaceAll("_", " ")}<input className="ds-input" name={key} defaultValue={editing?.[key] ?? ""} required={key === "name" || key === "slug"} /></label>)}
        <label className="ds-label">Contribution / description<textarea className="ds-input" name="contribution" defaultValue={editing?.contribution ?? ""} /></label>
        {kind === "influences" ? <>
          <label className="ds-label">Book title<input className="ds-input" name="book_title" defaultValue={editing?.book_title ?? ""} /></label>
          <label className="ds-label">Book URL<input className="ds-input" name="book_url" type="url" defaultValue={editing?.book_url ?? ""} /></label>
          <label className="ds-label">Private note (never public)<textarea className="ds-input" name="private_note" defaultValue={editing?.private_note ?? ""} /></label>
        </> : <><label className="ds-label">Deliverables (one per line)<textarea className="ds-input" name="deliverables" defaultValue={editing?.deliverables ?? ""} /></label>
          <label className="ds-label">Technologies (one per line)<textarea className="ds-input" name="technologies" defaultValue={editing?.technologies ?? ""} /></label>
          <label className="ds-label">Enquiry type<select className="ds-input" name="enquiry_type" defaultValue={editing?.enquiry_type ?? "other"}>
            <option value="web_project">Web project</option><option value="mobile_app">Mobile app</option><option value="other">Other</option></select></label>
          <fieldset><legend className="ds-label">Related case studies</legend>
            {projects.map((project) => <label key={project.id} className="ds-check"><input type="checkbox" name="related_projects" value={project.id}
              defaultChecked={!!editing?.related_projects?.includes(project.id)} /> {project.title}</label>)}
            {!projects.length && <p className="ds-muted text-sm">Choose a profile with case studies to link them.</p>}</fieldset>
          <label className="ds-label">Enquiry URL<input className="ds-input" type="url" name="enquiry_url" defaultValue={editing?.enquiry_url ?? ""} /></label>
          <label><input type="checkbox" name="available" defaultChecked={editing?.available} /> Available for enquiries</label></>}
        <label className="ds-label">Display order<input className="ds-input" type="number" min="0" name="position" defaultValue={editing?.position ?? 0} /></label>
        <label className="ds-label">Status<select className="ds-input" name="status" defaultValue={editing?.status ?? "draft"}>
          <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="ds-label">Schedule for later (optional)<input id="editorial-publish-at" className="ds-input" type="datetime-local" name="publish_at" defaultValue={toLocalDateTime(editing?.publish_at ?? null)} /></label>
        <div><button type="button" className="ds-link" onClick={() => { const el = document.getElementById("editorial-publish-at") as HTMLInputElement | null; if (el) el.value = nowLocalDateTime(); }}>Set publish time to now</button><span className="ds-muted text-sm"> — fill with current local time, then save.</span></div>
        <button disabled={!profile} className="ds-button ds-button-primary">Save</button>
        {editing && <button type="button" className="ds-link" onClick={() => setEditing(null)}>Cancel edit</button>}
      </form></section>
  </div>;
}
