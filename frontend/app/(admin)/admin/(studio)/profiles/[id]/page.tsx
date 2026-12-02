"use client";

import { useDocumentTitle } from "@/components/shared/use-document-title";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Breadcrumbs, Field } from "@/components/design-system/primitives";
import { CrudDetail, useUnsavedChanges } from "@/components/admin/crud";
import { StatusChip } from "@/components/admin/status-chip";
import { useStudioToast } from "@/components/admin/studio-shell";
import { MediaLibrary, type MediaAsset } from "@/components/admin/media-library";
import { PublishingReadinessPanel, type Readiness } from "@/components/admin/publishing-readiness-panel";
import { SiteSettingsPanel, type Settings } from "@/components/admin/site-settings-panel";
import { studioRequest, StudioError } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime, toUtcDateTime } from "@/lib/dates";
import type { ProfilePreview, PublicationStatus } from "@/lib/content";

type Fields = Pick<ProfilePreview, "display_name" | "slug" | "headline" | "bio" | "status" | "approved"> & { publish_local: string };
function fields(profile: ProfilePreview): Fields {
  return { display_name: profile.display_name, slug: profile.slug, headline: profile.headline, bio: profile.bio,
    status: profile.status, approved: profile.approved, publish_local: toLocalDateTime(profile.publish_at) };
}

export default function ProfileDetailPage() {
  useDocumentTitle("Profile");
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<ProfilePreview | null>(null);
  const [values, setValues] = useState<Fields | null>(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [readinessKey, setReadinessKey] = useState(0);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [publishingTogether, setPublishingTogether] = useState(false);
  const toast = useStudioToast();
  const dirty = !!profile && !!values && JSON.stringify(fields(profile)) !== JSON.stringify(values);
  const publishMissing = !!values && values.status === "published" && values.approved && !values.publish_local;
  const configuredSlugMatches = readiness?.checks.find((check) => check.key === "site_profile_slug")?.matches_site_profile_slug ?? null;
  const slugMismatchWarning = !!profile && !!values && configuredSlugMatches === true && profile.slug !== values.slug;
  useUnsavedChanges(dirty);
  const load = useCallback(async () => {
    try {
      const data = await studioRequest<ProfilePreview>(`/api/studio/profiles/${id}`);
      setProfile(data); setValues(fields(data)); setError(""); setFieldErrors({}); setReadinessKey((value) => value + 1);
    } catch { setError("Unable to load this profile. Check your connection and retry."); }
  }, [id]);
  useEffect(() => {
    let active = true;
    studioRequest<ProfilePreview>(`/api/studio/profiles/${id}`)
      .then((data) => { if (active) { setProfile(data); setValues(fields(data)); setError(""); setFieldErrors({}); setReadinessKey((value) => value + 1); } })
      .catch(() => { if (active) setError("Unable to load this profile. Check your connection and retry."); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    let active = true;
    studioRequest<Readiness>(`/api/studio/profiles/${id}?view=readiness`)
      .then((data) => { if (active) setReadiness(data); })
      .catch(() => { if (active) setReadiness(null); });
    return () => { active = false; };
  }, [id, readinessKey]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || !values) return;
    if (values.status === "archived" && profile.status !== "archived" &&
        !window.confirm("Archive this profile? It will no longer be public.")) return;
    if (publishMissing) {
      setError("A published, approved profile needs a publish time. Choose “Set publish time to now” or set a date and time, then save; otherwise the public site stays hidden.");
      return;
    }
    setSaving(true);
    try {
      const { publish_local, ...rest } = values;
      const result = await studioRequest<ProfilePreview>(`/api/studio/profiles/${id}`, "PATCH", {
        ...rest, publish_at: toUtcDateTime(publish_local, profile.publish_at), expected_revision: profile.revision,
      });
      setProfile(result); setValues(fields(result)); setError(""); setFieldErrors({}); setReadinessKey((value) => value + 1); toast("Profile saved.");
    } catch (reason) {
      if (reason instanceof StudioError && reason.fields) {
        setFieldErrors(reason.fields);
        setError("Please correct the highlighted fields.");
      } else {
        setFieldErrors({});
        setError(reason instanceof StudioError && reason.status === 409
          ? "This profile changed elsewhere or the slug is unavailable. Reload before retrying; unsaved edits will be lost."
          : reason instanceof Error ? reason.message : "Unable to save.");
      }
    } finally { setSaving(false); }
  }
  async function portrait(asset: MediaAsset | null) {
    if (!profile) return;
    if (dirty) { setError("Save or discard profile edits before changing the portrait."); return; }
    if (asset && (asset.visibility !== "public" || asset.upload_status !== "ready")) {
      setError("Choose a ready public image for the public portrait."); return;
    }
    if (!asset && !window.confirm("Remove the portrait from this profile?")) return;
    try {
      await studioRequest(`/api/studio/profiles/${id}`, "POST", { asset_id: asset?.id ?? null, expected_revision: profile.revision });
      toast(asset ? "Portrait updated." : "Portrait removed.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update portrait."); }
  }

  async function publishTogether() {
    if (!profile || !settings) return;
    if (dirty) { setError("Save or discard profile edits before publishing profile and settings together."); return; }
    const confirmed = window.confirm(
      "Publish profile and site settings together?\n\nThis will immediately set both records to:\n- Status: Published\n- Approved: checked\n- Publish time: now\n\nIf the profile is already publicly visible and due, its public identity page, site navigation, social links (if enabled), and résumé visibility (if enabled and career content exists) can become public. Save any unsaved edits first."
    );
    if (!confirmed) return;
    setPublishingTogether(true);
    try {
      const result = await studioRequest<{ profile: ProfilePreview; settings: Settings }>(`/api/studio/profiles/${id}?operation=publish-together`, "POST", {
        expected_profile_revision: profile.revision,
        expected_settings_revision: settings.revision,
      });
      setProfile(result.profile);
      setValues(fields(result.profile));
      setSettings(result.settings);
      setError("");
      setReadinessKey((value) => value + 1);
      toast("Profile and site settings published.");
    } catch (reason) {
      setError(reason instanceof StudioError && reason.status === 409
        ? "Profile or site settings changed elsewhere. Reload before retrying."
        : reason instanceof Error ? reason.message : "Unable to publish profile and settings together.");
    } finally { setPublishingTogether(false); }
  }
  return <div className="space-y-7">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Profiles", href: "/admin/profiles" }, { label: profile?.display_name ?? "Profile" }]} />
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-semibold">{profile?.display_name ?? "Profile"}</h1>{profile && <div className="mt-3 flex items-center gap-3"><StatusChip status={profile.status} /><span className="ds-muted text-sm">Revision {profile.revision}</span></div>}</div>{profile && <div className="flex flex-wrap gap-2"><Link className="ds-button ds-button-secondary" href={`/admin/profiles/${profile.id}/identity`}>Manage identity</Link><Link className="ds-button ds-button-secondary" href={`/admin/profiles/${profile.id}/social-links`}>Manage social links</Link><Link className="ds-button ds-button-secondary" href={`/admin/profiles/${profile.id}/career`}>Manage career</Link><Link className="ds-button ds-button-secondary" href={`/admin/profiles/${profile.id}/portfolio`}>Manage portfolio</Link><Link className="ds-button ds-button-secondary" href={`/admin/preview/${profile.id}`}>Preview</Link></div>}</header>
    {slugMismatchWarning && <div role="status" className="ds-card border-amber-300 bg-amber-50 text-amber-950"><p className="font-medium">Slug change warning</p><p className="mt-1 text-sm">This profile currently matches the configured site profile slug. Saving a different slug will make it no longer match, which can hide public pages that depend on that configuration until the frontend environment is updated and redeployed.</p></div>}
    {error && <div role="alert" className="ds-card"><p>{error}</p><button className="ds-link mt-2" type="button" onClick={() => { if (!dirty || window.confirm("Discard unsaved edits and reload?")) void load(); }}>Reload profile</button></div>}
    {profile && settings && <section className="ds-card space-y-3"><h2 className="text-lg font-semibold">Publish profile and settings together</h2><p className="ds-muted text-sm">Sets profile and site settings to Published, Approved, and publish time = now in one transaction. Existing separate controls remain available below.</p><div className="flex flex-wrap items-center gap-3"><button type="button" className="ds-button ds-button-primary" onClick={() => void publishTogether()} disabled={publishingTogether || dirty || saving}>{publishingTogether ? "Publishing…" : "Publish profile and settings together"}</button>{dirty && <span className="ds-muted text-sm">Save or discard unsaved edits first.</span>}</div></section>}
    {!profile || !values ? !error && <p role="status">Loading profile…</p> : <CrudDetail onSubmit={save}>
      <Field id="edit-name" label="Display name" required maxLength={150} value={values.display_name} onChange={(event) => { setValues({ ...values, display_name: event.target.value }); setFieldErrors((current) => ({ ...current, display_name: [] })); }} hint={`${values.display_name.length}/150`} error={fieldErrors.display_name?.[0]} />
      <Field id="edit-slug" label="Slug" required maxLength={120} pattern="[a-zA-Z0-9_-]+" value={values.slug} onChange={(event) => { setValues({ ...values, slug: event.target.value }); setFieldErrors((current) => ({ ...current, slug: [] })); }} hint={`${values.slug.length}/120`} error={fieldErrors.slug?.[0]} />
      <Field id="edit-headline" label="Headline" maxLength={250} value={values.headline} onChange={(event) => { setValues({ ...values, headline: event.target.value }); setFieldErrors((current) => ({ ...current, headline: [] })); }} hint={`${values.headline.length}/250`} error={fieldErrors.headline?.[0]} />
      <label className="ds-label" htmlFor="edit-bio">Biography</label><textarea id="edit-bio" className="ds-input min-h-40" aria-invalid={fieldErrors.bio?.[0] ? true : undefined} aria-describedby={fieldErrors.bio?.[0] ? "edit-bio-error" : undefined} value={values.bio} onChange={(event) => { setValues({ ...values, bio: event.target.value }); setFieldErrors((current) => ({ ...current, bio: [] })); }} />{fieldErrors.bio?.[0] && <p id="edit-bio-error" className="text-sm font-medium text-red-700 dark:text-red-300" role="alert">{fieldErrors.bio[0]}</p>}
      <label className="ds-label" htmlFor="edit-status">Status</label><select id="edit-status" className="ds-input" value={values.status} onChange={(event) => setValues({ ...values, status: event.target.value as PublicationStatus })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select>
      <label className="flex items-center gap-2"><input type="checkbox" checked={values.approved} onChange={(event) => setValues({ ...values, approved: event.target.checked })} />Approved for publication</label>
      <Field id="edit-publish-at" label="Publish at (your local time)" type="datetime-local" value={values.publish_local} onChange={(event) => setValues({ ...values, publish_local: event.target.value })} hint="Status, approval and a due publication time are all required for public visibility." error={publishMissing ? "Required when status is Published and approval is checked." : undefined} />
      <div><button type="button" className="ds-link" onClick={() => setValues({ ...values, publish_local: nowLocalDateTime() })}>Set publish time to now</button><span className="ds-muted text-sm"> — fills the publish time with the current local time. You still need to save changes.</span></div>
      <div className="flex flex-wrap items-center gap-3"><button type="submit" className="ds-button ds-button-primary" disabled={!dirty || saving || publishMissing}>{saving ? "Saving…" : "Save changes"}</button>{dirty && <span className="ds-muted text-sm">Unsaved changes</span>}</div>
    </CrudDetail>}
    {profile && <PublishingReadinessPanel profileId={id} refreshKey={readinessKey} />}
    {profile && <section className="ds-card space-y-4"><h2 className="text-lg font-semibold">Editorial portrait</h2><p className="ds-muted text-sm">Choose a ready public image. Public images are accessible by URL.</p><div className="flex flex-wrap gap-3"><MediaLibrary onSelect={(asset) => { void portrait(asset); }} /><button type="button" className="ds-button ds-button-secondary" onClick={() => void portrait(null)}>Remove portrait</button></div></section>}
    {profile && <SiteSettingsPanel profileId={id} otherDirty={dirty} onSettings={setSettings} />}
  </div>;
}
