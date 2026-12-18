"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BusyButton, Toggle, useBusyAction } from "@/components/admin/ui/index";
import { SingleProfile } from "@/components/admin/single-profile";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";

/** Phase R10: optional sections. Every switch starts off; nothing new appears on the site until the owner turns it on. */
export type FeatureKey = "testimonials" | "service_pricing" | "links_page" | "faq" | "awards" | "languages" | "speaking_page" | "library";
type StudioFeatures = { profile: number; revision: number; values: Record<FeatureKey, boolean>;
  features: { key: FeatureKey; name: string; description: string }[] };

/** Where each feature's content is edited. */
const EDIT: Record<FeatureKey, { href: string; label: string }> = {
  testimonials: { href: "/admin/testimonials", label: "Edit testimonials" },
  service_pricing: { href: "/admin/services", label: "Set prices on your services" },
  links_page: { href: "/admin/links", label: "Edit your links" },
  faq: { href: "/admin/more?tab=faq", label: "Edit your questions" },
  awards: { href: "/admin/more?tab=awards", label: "Edit your awards" },
  languages: { href: "/admin/more?tab=languages", label: "Edit your languages" },
  speaking_page: { href: "/admin/speaking", label: "Edit your speaking topics" },
  library: { href: "/admin/library", label: "Edit your books and quotes" },
};

const ADDRESS: Partial<Record<FeatureKey, string>> = { links_page: "/links", speaking_page: "/speaking", library: "/library" };

export function FeaturesPage() {
  return <SingleProfile>{(id) => <FeaturesEditor profileId={Number(id)} />}</SingleProfile>;
}

function FeaturesEditor({ profileId }: { profileId: number }) {
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [data, setData] = useState<StudioFeatures | null>(null);
  const [values, setValues] = useState<Record<FeatureKey, boolean> | null>(null);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    try {
      const loaded = await studioRequest<StudioFeatures>(`/api/studio/site-features?profile=${profileId}`);
      setData(loaded); setValues(loaded.values); setMessage("");
    } catch { setMessage("Unable to load your features. Check your connection and retry."); }
  }, [profileId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  if (message && !data) return <p role="alert" className="ds-card">{message}</p>;
  if (!data || !values) return <p role="status" className="ds-muted">Loading your features…</p>;
  const dirty = JSON.stringify(values) !== JSON.stringify(data.values);

  async function save() {
    if (!data || !values) return;
    await actions.run("save", async () => {
      try {
        const saved = await studioRequest<StudioFeatures>("/api/studio/site-features", "POST", { profile: profileId, expected_revision: data.revision, values });
        setData(saved); setValues(saved.values); setMessage("");
        toast("Features saved. Your site shows the sections you switched on.");
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) setMessage("Features were changed in another window. Reload to see the latest version.");
        else setMessage("Not saved. Check your connection and retry.");
      }
    });
  }

  return <div className="grid gap-8">
    <header>
      <h1 className="text-3xl font-semibold">Features</h1>
      <p className="ds-muted">Optional sections for your site. Each one stays hidden until you switch it on here, so you can prepare the content first.</p>
    </header>
    {message && <p role="alert" className="ds-card text-red-700">{message}</p>}
    <ul className="grid gap-4" aria-label="Features">
      {data.features.map((feature) => <li key={feature.key} className="ds-card grid gap-3">
        <Toggle id={`feature-${feature.key}`} label={feature.name} hint={feature.description} checked={values[feature.key]}
          onChange={(value) => setValues((current) => current && { ...current, [feature.key]: value })} />
        <p className="text-sm"><Link className="ds-link" href={EDIT[feature.key].href}>{EDIT[feature.key].label}</Link>
          {ADDRESS[feature.key] && <span className="ds-muted"> · Address: {ADDRESS[feature.key]}</span>}</p>
      </li>)}
    </ul>
    <div className="flex flex-wrap items-center gap-3">
      <BusyButton className="ds-button ds-button-primary" busy={actions.pending === "save"} busyText="Saving…" disabled={!dirty} onClick={() => void save()}>Save</BusyButton>
      {dirty && <button type="button" className="ds-button ds-button-secondary" onClick={() => setValues(data.values)}>Undo changes</button>}
    </div>
  </div>;
}

/** Whether a feature is on (null while loading or when the check fails, so no notice flashes). */
export function useFeature(profileId: number | null, key: FeatureKey): boolean | null {
  const [value, setValue] = useState<boolean | null>(null);
  useEffect(() => {
    if (!profileId) return;
    let active = true;
    studioRequest<StudioFeatures>(`/api/studio/site-features?profile=${profileId}`)
      .then((loaded) => { if (active) setValue(loaded.values[key] === true); })
      .catch(() => { if (active) setValue(null); });
    return () => { active = false; };
  }, [profileId, key]);
  return value;
}

/** Shown on an editor whose section is switched off: the content is kept but not shown on the site. */
export function FeatureOffNotice({ name }: { name: string }) {
  return <p className="studio-note" role="status">{name} is switched off, so nothing here shows on your site yet.
    {" "}<Link className="ds-link" href="/admin/features">Switch it on in Features</Link> when you are ready.</p>;
}
