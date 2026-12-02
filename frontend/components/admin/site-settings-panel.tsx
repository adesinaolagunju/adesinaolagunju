"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Field } from "@/components/design-system/primitives";
import { useUnsavedChanges } from "@/components/admin/crud";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime, toUtcDateTime } from "@/lib/dates";

export type Settings = { exists: boolean; revision: number | null; status: "draft" | "published" | "archived"; approved: boolean; publish_at: string | null; show_social_links: boolean; show_resume: boolean; contact_email: string; show_contact_email: boolean; whatsapp_number: string; show_whatsapp: boolean; location: string; show_location: boolean };
type Form = Pick<Settings, "status" | "approved" | "show_social_links" | "show_resume" | "contact_email" | "show_contact_email" | "whatsapp_number" | "show_whatsapp" | "location" | "show_location"> & { publish_local: string };
const asForm = (value: Settings): Form => ({ status: value.status, approved: value.approved, show_social_links: value.show_social_links, show_resume: value.show_resume, contact_email: value.contact_email, show_contact_email: value.show_contact_email, whatsapp_number: value.whatsapp_number, show_whatsapp: value.show_whatsapp, location: value.location, show_location: value.show_location, publish_local: toLocalDateTime(value.publish_at) });

export function SiteSettingsPanel({ profileId, otherDirty, onSettings }: { profileId: string; otherDirty: boolean; onSettings?: (settings: Settings) => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const toast = useStudioToast();
  const dirty = !!settings && !!form && JSON.stringify(asForm(settings)) !== JSON.stringify(form);
  const publishMissing = !!form && form.status === "published" && form.approved && !form.publish_local;
  useUnsavedChanges(dirty);
  useEffect(() => {
    let active = true;
    studioRequest<Settings>(`/api/studio/profiles/${profileId}?view=settings`)
      .then((result) => { if (active) { setSettings(result); setForm(asForm(result)); onSettings?.(result); setFieldErrors({}); } })
      .catch(() => { if (active) setError("Unable to load site settings."); });
    return () => { active = false; };
  }, [profileId, onSettings]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || !form) return;
    if (otherDirty) { setError("Save or discard profile edits before changing site settings."); return; }
    if (form.status === "archived" && settings.status !== "archived" && !window.confirm("Archive site settings? Public identity pages will be hidden.")) return;
    if (publishMissing) {
      setError("Published, approved site settings need a publish time. Choose “Set publish time to now” or set a date and time, then save; otherwise the public site stays hidden.");
      return;
    }
    setSaving(true);
    try {
      const result = await studioRequest<Settings>(`/api/studio/profiles/${profileId}?operation=settings`, "POST", {
        expected_revision: settings.revision, status: form.status, approved: form.approved,
        publish_at: toUtcDateTime(form.publish_local, settings.publish_at), show_social_links: form.show_social_links,
        show_resume: form.show_resume,
        contact_email: form.contact_email, show_contact_email: form.show_contact_email,
        whatsapp_number: form.whatsapp_number, show_whatsapp: form.show_whatsapp,
        location: form.location, show_location: form.show_location,
      });
      setSettings(result); setForm(asForm(result)); onSettings?.(result); setError(""); setFieldErrors({}); toast("Site settings saved.");
    } catch (reason) {
      if (reason && typeof reason === "object" && "fields" in reason && reason.fields && typeof reason.fields === "object") {
        setFieldErrors(reason.fields as Record<string, string[]>);
        setError("Please correct the highlighted fields.");
      } else {
        setFieldErrors({});
        setError(reason instanceof Error ? reason.message : "Unable to save site settings.");
      }
    }
    finally { setSaving(false); }
  }
  return <section className="ds-card space-y-4"><h2 className="text-lg font-semibold">Public site settings</h2><p className="ds-muted text-sm">Public identity requires both this setting and the profile to be approved, published and due.</p>
    {error && <p role="alert">{error}</p>}
    {settings && form ? <form onSubmit={save} className="grid max-w-xl gap-4">
      <label className="ds-label">Status<select className="ds-input" aria-invalid={fieldErrors.status?.[0] ? true : undefined} aria-describedby={fieldErrors.status?.[0] ? "settings-status-error" : undefined} value={form.status} onChange={(event) => { setForm({ ...form, status: event.target.value as Form["status"] }); setFieldErrors((current) => ({ ...current, status: [] })); }}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>{fieldErrors.status?.[0] && <p id="settings-status-error" className="text-sm font-medium text-red-700 dark:text-red-300" role="alert">{fieldErrors.status[0]}</p>}
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.approved} onChange={(event) => setForm({ ...form, approved: event.target.checked })} />Approved for publication</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.show_social_links} onChange={(event) => setForm({ ...form, show_social_links: event.target.checked })} />Show public social links</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.show_resume} onChange={(event) => setForm({ ...form, show_resume: event.target.checked })} />Publish résumé and PDF</label>
      <div className="border-t pt-4"><p className="font-medium">Public contact details</p><p className="ds-muted mt-1 text-sm">Each field is private by default. Enable its public switch only when approved for publication.</p></div>
      <Field id="settings-contact-email" label="Contact email" type="email" maxLength={254} value={form.contact_email} onChange={(event) => { setForm({ ...form, contact_email: event.target.value }); setFieldErrors((current) => ({ ...current, contact_email: [] })); }} error={fieldErrors.contact_email?.[0]} />
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.show_contact_email} onChange={(event) => setForm({ ...form, show_contact_email: event.target.checked })} />Show contact email publicly</label>
      <Field id="settings-whatsapp" label="WhatsApp number" maxLength={20} value={form.whatsapp_number} onChange={(event) => { setForm({ ...form, whatsapp_number: event.target.value }); setFieldErrors((current) => ({ ...current, whatsapp_number: [] })); }} hint="Use international digits, e.g. +2348012345678." error={fieldErrors.whatsapp_number?.[0]} />
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.show_whatsapp} onChange={(event) => setForm({ ...form, show_whatsapp: event.target.checked })} />Show WhatsApp publicly</label>
      <Field id="settings-location" label="Location" maxLength={200} value={form.location} onChange={(event) => { setForm({ ...form, location: event.target.value }); setFieldErrors((current) => ({ ...current, location: [] })); }} error={fieldErrors.location?.[0]} />
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.show_location} onChange={(event) => setForm({ ...form, show_location: event.target.checked })} />Show location publicly</label>
      <Field id="settings-publish" label="Publish at (your local time)" type="datetime-local" value={form.publish_local} onChange={(event) => { setForm({ ...form, publish_local: event.target.value }); setFieldErrors((current) => ({ ...current, publish_at: [] })); }} error={fieldErrors.publish_at?.[0] ?? (publishMissing ? "Required when status is Published and approval is checked." : undefined)} />
      <div><button type="button" className="ds-link" onClick={() => setForm({ ...form, publish_local: nowLocalDateTime() })}>Set publish time to now</button><span className="ds-muted text-sm"> — fills the publish time with the current local time. You still need to save site settings.</span></div>
      <button type="submit" disabled={!dirty || saving || publishMissing} className="ds-button ds-button-primary">{saving ? "Saving…" : "Save site settings"}</button>
    </form> : !error && <p role="status">Loading settings…</p>}
  </section>;
}
