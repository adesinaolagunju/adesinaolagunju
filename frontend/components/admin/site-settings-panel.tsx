"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Field } from "@/components/design-system/primitives";
import { useUnsavedChanges } from "@/components/admin/crud";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime, toUtcDateTime } from "@/lib/dates";

type Settings = { exists: boolean; revision: number | null; status: "draft" | "published" | "archived"; approved: boolean; publish_at: string | null; show_social_links: boolean; show_resume: boolean };
type Form = Pick<Settings, "status" | "approved" | "show_social_links" | "show_resume"> & { publish_local: string };
const asForm = (value: Settings): Form => ({ status: value.status, approved: value.approved, show_social_links: value.show_social_links, show_resume: value.show_resume, publish_local: toLocalDateTime(value.publish_at) });

export function SiteSettingsPanel({ profileId, otherDirty }: { profileId: string; otherDirty: boolean }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const toast = useStudioToast();
  const dirty = !!settings && !!form && JSON.stringify(asForm(settings)) !== JSON.stringify(form);
  const publishMissing = !!form && form.status === "published" && form.approved && !form.publish_local;
  useUnsavedChanges(dirty);
  useEffect(() => {
    let active = true;
    studioRequest<Settings>(`/api/studio/profiles/${profileId}?view=settings`)
      .then((result) => { if (active) { setSettings(result); setForm(asForm(result)); } })
      .catch(() => { if (active) setError("Unable to load site settings."); });
    return () => { active = false; };
  }, [profileId]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || !form) return;
    if (otherDirty) { setError("Save or discard profile edits before changing site settings."); return; }
    if (form.status === "archived" && settings.status !== "archived" && !window.confirm("Archive site settings? Public identity pages will be hidden.")) return;
    if (publishMissing) {
      setError("Published, approved site settings need a publish time. Choose “Publish now” or set a date and time; otherwise the public site stays hidden.");
      return;
    }
    setSaving(true);
    try {
      const result = await studioRequest<Settings>(`/api/studio/profiles/${profileId}?operation=settings`, "POST", {
        expected_revision: settings.revision, status: form.status, approved: form.approved,
        publish_at: toUtcDateTime(form.publish_local, settings.publish_at), show_social_links: form.show_social_links,
        show_resume: form.show_resume,
      });
      setSettings(result); setForm(asForm(result)); setError(""); toast("Site settings saved.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save site settings."); }
    finally { setSaving(false); }
  }
  return <section className="ds-card space-y-4"><h2 className="text-lg font-semibold">Public site settings</h2><p className="ds-muted text-sm">Public identity requires both this setting and the profile to be approved, published and due.</p>
    {error && <p role="alert">{error}</p>}
    {settings && form ? <form onSubmit={save} className="grid max-w-xl gap-4">
      <label className="ds-label">Status<select className="ds-input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Form["status"] })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.approved} onChange={(event) => setForm({ ...form, approved: event.target.checked })} />Approved for publication</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.show_social_links} onChange={(event) => setForm({ ...form, show_social_links: event.target.checked })} />Show public social links</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.show_resume} onChange={(event) => setForm({ ...form, show_resume: event.target.checked })} />Publish résumé and PDF</label>
      <Field id="settings-publish" label="Publish at (your local time)" type="datetime-local" value={form.publish_local} onChange={(event) => setForm({ ...form, publish_local: event.target.value })} error={publishMissing ? "Required when status is Published and approval is checked." : undefined} />
      <div><button type="button" className="ds-link" onClick={() => setForm({ ...form, publish_local: nowLocalDateTime() })}>Publish now</button><span className="ds-muted text-sm"> — sets the publish time to the current local time.</span></div>
      <button type="submit" disabled={!dirty || saving || publishMissing} className="ds-button ds-button-primary">{saving ? "Saving…" : "Save site settings"}</button>
    </form> : !error && <p role="status">Loading settings…</p>}
  </section>;
}
