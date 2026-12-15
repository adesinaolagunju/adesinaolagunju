"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { TextField, Toggle } from "@/components/admin/ui/fields";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { useUnsavedGuard } from "@/components/admin/ui/editor-shell";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";

/**
 * Contact & display: what the public site shows. Every contact detail is private until its own switch is on.
 * There is no status or publish time here: site settings never publish anything by themselves; the profile does.
 */
export type Settings = {
  exists: boolean; revision: number | null; show_social_links: boolean; show_resume: boolean;
  contact_email: string; show_contact_email: boolean; whatsapp_number: string; show_whatsapp: boolean;
  location: string; show_location: boolean;
};
type Form = Omit<Settings, "exists" | "revision">;

function asForm(value: Settings): Form {
  return { show_social_links: value.show_social_links, show_resume: value.show_resume, contact_email: value.contact_email,
    show_contact_email: value.show_contact_email, whatsapp_number: value.whatsapp_number, show_whatsapp: value.show_whatsapp,
    location: value.location, show_location: value.show_location };
}

export function ContactDisplay({ profileId }: { profileId: string }) {
  const toast = useStudioToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const dirty = Boolean(settings && form && JSON.stringify(asForm(settings)) !== JSON.stringify(form));
  useUnsavedGuard(dirty);

  async function reload() {
    const result = await studioRequest<Settings>(`/api/studio/profiles/${profileId}?view=settings`);
    setSettings(result); setForm(asForm(result));
  }
  useEffect(() => {
    let active = true;
    studioRequest<Settings>(`/api/studio/profiles/${profileId}?view=settings`)
      .then((result) => { if (active) { setSettings(result); setForm(asForm(result)); } })
      .catch(() => { if (active) setError("Unable to load contact and display settings."); });
    return () => { active = false; };
  }, [profileId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || !form) return;
    setSaving(true); setError(""); setErrors({});
    try {
      const result = await studioRequest<Settings>(`/api/studio/profiles/${profileId}?operation=settings`, "POST", {
        expected_revision: settings.revision, ...form,
      });
      setSettings(result); setForm(asForm(result)); toast("Contact and display saved.");
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError("Check the highlighted fields."); }
      else setError(reason instanceof Error ? reason.message : "Unable to save contact and display settings.");
    } finally { setSaving(false); }
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => (current ? { ...current, [key]: value } : current));
  const err = (key: string) => errors[key]?.[0];

  return <section className="ds-card grid gap-6" aria-label="Contact and display">
    {error && <p role="alert" className="text-sm">{error}</p>}
    {!settings || !form ? (!error && <p role="status">Loading…</p>) : <form onSubmit={save} className="grid max-w-xl gap-6" noValidate>
      <fieldset className="grid gap-4"><legend className="text-lg font-semibold">Public contact details</legend>
        <p className="ds-muted text-sm">Each detail is private until its own switch is on.</p>
        <TextField id="contact-email" label="Public email" type="email" maxLength={254} value={form.contact_email} error={err("contact_email")}
          onChange={(e) => set("contact_email", e.target.value)} />
        <Toggle id="show-contact-email" label="Show email publicly" checked={form.show_contact_email} onChange={(v) => set("show_contact_email", v)} />
        <TextField id="whatsapp" label="WhatsApp number" maxLength={20} hint="International digits, for example +2348012345678." value={form.whatsapp_number}
          error={err("whatsapp_number")} onChange={(e) => set("whatsapp_number", e.target.value)} />
        <Toggle id="show-whatsapp" label="Show WhatsApp publicly" checked={form.show_whatsapp} onChange={(v) => set("show_whatsapp", v)} />
        <TextField id="location" label="Location" maxLength={200} value={form.location} error={err("location")} onChange={(e) => set("location", e.target.value)} />
        <Toggle id="show-location" label="Show location publicly" checked={form.show_location} onChange={(v) => set("show_location", v)} />
      </fieldset>
      <fieldset className="grid gap-4 border-t border-[color:var(--border)] pt-4"><legend className="text-lg font-semibold">Social links</legend>
        <Toggle id="show-social" label="Show social links on the site" checked={form.show_social_links} onChange={(v) => set("show_social_links", v)} />
      </fieldset>
      <fieldset className="grid gap-4 border-t border-[color:var(--border)] pt-4"><legend className="text-lg font-semibold">Résumé PDF</legend>
        <p className="ds-muted text-sm">The résumé PDF is built from your public career details (experience, education, skills and verified credentials). It updates when those change.</p>
        <Toggle id="show-resume" label="Show download link" hint="Adds a Download résumé (PDF) link to the Experience page."
          checked={form.show_resume} onChange={(v) => set("show_resume", v)} />
        <p className="text-sm"><a className="ds-link" href="/resume.pdf" target="_blank" rel="noopener noreferrer">Open the current PDF<span className="sr-only"> (opens in a new tab)</span></a></p>
      </fieldset>
      <div><BusyButton type="submit" disabled={!dirty || saving} busy={saving} busyText="Saving…" className="ds-button ds-button-primary">Save contact and display</BusyButton>
        {dirty && <span className="ds-muted ml-3 text-sm">Unsaved changes</span>}</div>
    </form>}
    <ConflictDialog open={conflict} unsaved={form} onReload={() => { setConflict(false); void reload(); }} onClose={() => setConflict(false)} />
  </section>;
}
