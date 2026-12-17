"use client";

import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BusyButton, Select, TextField, Toggle, useBusyAction } from "@/components/admin/ui/index";
import { SingleProfile } from "@/components/admin/single-profile";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";

type Location = "header" | "more" | "footer" | "hidden";
type MenuItem = { key: string; label: string; location: Location; url?: string; new_tab?: boolean };
type Settings = {
  header_cta_enabled: boolean; header_cta_label: string; header_cta_href: string;
  availability_status: string; availability_text: string; footer_tagline: string;
  footer_cta_enabled: boolean; footer_cta_title: string; footer_cta_label: string; footer_cta_href: string;
  footer_note: string; show_local_time: boolean; time_zone: string; show_back_to_top: boolean;
};
type Values = Settings & { navigation: MenuItem[] };
type Page = { key: string; label: string; path: string; has_content: boolean };
type StudioChrome = {
  profile: number; revision: number; values: Values; pages: Page[]; availability: { key: string; text: string }[];
  time_zones: string[]; limits: { header: number; items: number }; headline: string;
};

const LOCATIONS: { value: Location; label: string }[] = [
  { value: "header", label: "Header" }, { value: "more", label: "More menu" },
  { value: "footer", label: "Footer only" }, { value: "hidden", label: "Hidden" },
];

export function SiteChromePage() {
  return <SingleProfile>{(id) => <SiteChromeEditor profileId={Number(id)} />}</SingleProfile>;
}

function SiteChromeEditor({ profileId }: { profileId: number }) {
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [data, setData] = useState<StudioChrome | null>(null);
  const [values, setValues] = useState<Values | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const loaded = await studioRequest<StudioChrome>(`/api/studio/site-chrome?profile=${profileId}`);
      setData(loaded); setValues(loaded.values); setErrors({}); setMessage("");
    } catch { setMessage("Unable to load the header and footer settings. Check your connection and retry."); }
  }, [profileId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const dirty = useMemo(() => Boolean(data && values && JSON.stringify(data.values) !== JSON.stringify(values)), [data, values]);
  if (message && !data) return <p role="alert" className="ds-card">{message}</p>;
  if (!data || !values) return <p role="status" className="ds-muted">Loading the header and footer…</p>;
  const pages = new Map(data.pages.map((page) => [page.key, page]));
  const headerCount = values.navigation.filter((item) => item.location === "header").length;

  function set<K extends keyof Values>(key: K, value: Values[K]) { setValues((current) => current && { ...current, [key]: value }); }
  function setItem(index: number, change: Partial<MenuItem>) {
    setValues((current) => current && { ...current, navigation: current.navigation.map((item, at) => at === index ? { ...item, ...change } : item) });
  }
  function move(index: number, direction: -1 | 1) {
    setValues((current) => {
      if (!current) return current;
      const next = [...current.navigation];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, navigation: next };
    });
  }

  async function save() {
    if (!values || !data) return;
    await actions.run("save", async () => {
      try {
        const saved = await studioRequest<StudioChrome>("/api/studio/site-chrome", "POST", { profile: profileId, expected_revision: data.revision, ...values });
        setData(saved); setValues(saved.values); setErrors({}); setMessage("");
        toast("Header and footer saved. Your site uses them now.");
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) setMessage("These settings were changed in another window. Reload to see the latest version.");
        else if (reason instanceof StudioError && reason.fields) { setErrors(reason.fields); setMessage("Not saved. Fix the problems shown below."); }
        else setMessage("Not saved. Check your connection and retry.");
      }
    });
  }

  return <div className="grid gap-8">
    <header className="studio-appearance-header">
      <div>
        <h1 className="text-3xl font-semibold">Header &amp; footer</h1>
        <p className="ds-muted">Your menu, the header button, availability and the footer. Page addresses never change; only their names do.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {dirty && <span className="studio-badge is-warning">Unsaved changes</span>}
        <a className="ds-button ds-button-secondary inline-flex items-center gap-2" href="/" target="_blank" rel="noopener noreferrer">
          View site<ExternalLink aria-hidden="true" size={16} /></a>
        <button type="button" className="ds-button ds-button-secondary" disabled={!dirty || actions.busy}
          onClick={() => { setValues(data.values); setErrors({}); setMessage(""); }}>Discard</button>
        <BusyButton className="ds-button ds-button-primary" busy={actions.pending === "save"} busyText="Saving…" disabled={!dirty}
          onClick={() => void save()}>Save</BusyButton>
      </div>
    </header>
    {message && <p role="alert" className="ds-card text-red-700">{message}</p>}

    <section aria-labelledby="menu-heading" className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="menu-heading" className="text-xl font-semibold">Menu</h2>
          <p className="ds-muted text-sm">Order, names and where each link shows. Up to {data.limits.header} links fit in the header; put the rest in the More menu.
            Every page also appears in the footer unless it is hidden.</p>
        </div>
        <button type="button" className="ds-button ds-button-secondary inline-flex items-center gap-2" disabled={values.navigation.length >= data.limits.items}
          onClick={() => set("navigation", [...values.navigation, { key: "custom", label: "", location: "footer", url: "", new_tab: true }])}>
          <Plus aria-hidden="true" size={16} />Add a link</button>
      </div>
      {headerCount > data.limits.header && <p role="alert" className="text-sm text-red-700">The header has {headerCount} links; it has room for {data.limits.header}.</p>}
      {errors.navigation && <ul role="alert" className="grid gap-1 text-sm text-red-700">{errors.navigation.map((item) => <li key={item}>{item}</li>)}</ul>}
      <ol className="grid gap-2" aria-label="Menu items">
        {values.navigation.map((item, index) => {
          const page = pages.get(item.key);
          const name = page ? page.label : item.label || "Custom link";
          return <li key={`${item.key}-${index}`} className="ds-card studio-menu-row">
            <span className="studio-menu-order">
              <button type="button" className="studio-icon-button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${name} up`} title="Move up"><ArrowUp aria-hidden="true" size={16} /></button>
              <button type="button" className="studio-icon-button" disabled={index === values.navigation.length - 1} onClick={() => move(index, 1)} aria-label={`Move ${name} down`} title="Move down"><ArrowDown aria-hidden="true" size={16} /></button>
            </span>
            <span className="studio-menu-fields">
              <span className="flex flex-wrap items-center gap-2 text-sm">
                <strong>{page ? page.label : "Custom link"}</strong>
                {page && <code className="ds-muted">{page.path}</code>}
                {page && !page.has_content && <span className="studio-badge is-warning">No published content: not shown</span>}
              </span>
              <span className="studio-menu-inputs">
                <TextField label="Name in the menu" maxLength={40} placeholder={page?.label ?? "Label"} value={item.label}
                  onChange={(event) => setItem(index, { label: event.target.value })} />
                <Select label="Show in" value={item.location} onChange={(event) => setItem(index, { location: event.target.value as Location })}>
                  {LOCATIONS.map((location) => <option key={location.value} value={location.value}>{location.label}</option>)}
                </Select>
                {item.key === "custom" && <TextField label="Link" placeholder="https://… or /path" value={item.url ?? ""}
                  onChange={(event) => setItem(index, { url: event.target.value })} />}
              </span>
              {item.key === "custom" && <span className="flex flex-wrap items-center gap-4">
                <Toggle id={`new-tab-${index}`} label="Open in a new tab" checked={item.new_tab === true} onChange={(value) => setItem(index, { new_tab: value })} />
                <button type="button" className="ds-link text-sm text-red-700 inline-flex items-center gap-1"
                  onClick={() => set("navigation", values.navigation.filter((_, at) => at !== index))}><Trash2 aria-hidden="true" size={14} />Remove link</button>
              </span>}
            </span>
          </li>;
        })}
      </ol>
    </section>

    <section aria-labelledby="header-heading" className="ds-card grid gap-5">
      <h2 id="header-heading" className="text-xl font-semibold">Header</h2>
      <Toggle id="header-cta" label="Show a button in the header" hint="A coloured button on the right, for example “Let's talk” or “Book a call”."
        checked={values.header_cta_enabled} onChange={(value) => set("header_cta_enabled", value)} />
      {values.header_cta_enabled && <div className="studio-colour-grid">
        <TextField label="Button text" maxLength={40} value={values.header_cta_label} error={errors.header_cta_label?.[0]} onChange={(event) => set("header_cta_label", event.target.value)} />
        <TextField label="Button link" hint="/contact, https://…, mailto: or tel:" value={values.header_cta_href} error={errors.header_cta_href?.[0]} onChange={(event) => set("header_cta_href", event.target.value)} />
      </div>}
      <div className="studio-colour-grid">
        <Select label="Availability" hint="A small status pill in the header (wide screens), the mobile menu and the footer." value={values.availability_status}
          error={errors.availability_status?.[0]} onChange={(event) => set("availability_status", event.target.value)}>
          {data.availability.map((item) => <option key={item.key} value={item.key}>{item.key === "hidden" ? "Don't show" : item.text}</option>)}
        </Select>
        {values.availability_status !== "hidden" && <TextField label="Your own wording (optional)" maxLength={80}
          placeholder={data.availability.find((item) => item.key === values.availability_status)?.text} value={values.availability_text}
          error={errors.availability_text?.[0]} onChange={(event) => set("availability_text", event.target.value)} />}
      </div>
    </section>

    <section aria-labelledby="footer-heading" className="ds-card grid gap-5">
      <h2 id="footer-heading" className="text-xl font-semibold">Footer</h2>
      <TextField label="Tagline" maxLength={200} placeholder={data.headline || "Your headline"} hint="Under your name. Leave empty to use your headline."
        value={values.footer_tagline} error={errors.footer_tagline?.[0]} onChange={(event) => set("footer_tagline", event.target.value)} />
      <Toggle id="footer-cta" label="Show a call-to-action band above the footer" hint="Not shown on the contact page."
        checked={values.footer_cta_enabled} onChange={(value) => set("footer_cta_enabled", value)} />
      {values.footer_cta_enabled && <div className="studio-colour-grid">
        <TextField label="Band title" maxLength={120} value={values.footer_cta_title} error={errors.footer_cta_title?.[0]} onChange={(event) => set("footer_cta_title", event.target.value)} />
        <TextField label="Button text" maxLength={40} value={values.footer_cta_label} error={errors.footer_cta_label?.[0]} onChange={(event) => set("footer_cta_label", event.target.value)} />
        <TextField label="Button link" value={values.footer_cta_href} error={errors.footer_cta_href?.[0]} onChange={(event) => set("footer_cta_href", event.target.value)} />
      </div>}
      <TextField label="Note after the copyright (optional)" maxLength={120} placeholder="Built in Africa" value={values.footer_note}
        error={errors.footer_note?.[0]} onChange={(event) => set("footer_note", event.target.value)} />
      <Toggle id="local-time" label="Show my local time" hint="Helps visitors in other time zones know when you are likely to reply."
        checked={values.show_local_time} onChange={(value) => set("show_local_time", value)} />
      {values.show_local_time && <Select label="Time zone" value={values.time_zone} error={errors.time_zone?.[0]} onChange={(event) => set("time_zone", event.target.value)}>
        {(data.time_zones.includes(values.time_zone) ? data.time_zones : [values.time_zone, ...data.time_zones]).map((zone) =>
          <option key={zone} value={zone}>{zone.replaceAll("_", " ")}</option>)}
      </Select>}
      <Toggle id="back-to-top" label="Show “Back to top”" checked={values.show_back_to_top} onChange={(value) => set("show_back_to_top", value)} />
    </section>
  </div>;
}
