"use client";

import { ArrowDown, ArrowUp, Pencil, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { BusyButton, FormDialog, TextField, Toggle, useBusyAction, useConfirm } from "@/components/admin/ui/index";
import { useStudioToast } from "@/components/admin/studio-shell";
import { BrandIcon, SocialIconRow, channelsFor } from "@/components/public/social-icons";
import { platformInfo } from "@/lib/social-platforms";
import { studioRequest, StudioError } from "@/lib/studio-client";
import type { PublicSocialLink, SocialPlacement } from "@/lib/public-site";

type Platform = { key: string; name: string; group: string; hosts: string[]; handle_template: string | null };
export type SocialLinkRow = {
  id: number; profile: number; slug: string; platform: string; handle: string; label: string; url: string; position: number;
  status: string; publish_at: string | null; revision: number;
  show_in_footer: boolean; show_on_contact: boolean; show_in_hero: boolean; show_in_header: boolean; is_primary: boolean;
};
type Form = { platform: string; address: string; label: string; show_in_footer: boolean; show_on_contact: boolean; show_in_hero: boolean };

/** Placements the public site shows today. (Header placement arrives with the new header.) */
const PLACEMENT_FIELDS: { field: "show_in_footer" | "show_on_contact" | "show_in_hero"; label: string; placement: SocialPlacement }[] = [
  { field: "show_in_footer", label: "Footer", placement: "footer" },
  { field: "show_on_contact", label: "Contact page", placement: "contact" },
  { field: "show_in_hero", label: "Home page hero", placement: "hero" },
];

const EMPTY_FORM: Form = { platform: "", address: "", label: "", show_in_footer: true, show_on_contact: true, show_in_hero: false };

function looksLikeUrl(value: string) {
  return /^https?:\/\//i.test(value.trim());
}

/** The PATCH body: the backend's write serializer takes the whole row. */
function patchBody(row: SocialLinkRow, changes: Partial<SocialLinkRow>) {
  const next = { ...row, ...changes };
  return { expected_revision: row.revision, slug: next.slug, label: next.label, url: next.url, position: next.position,
    status: next.status, publish_at: next.publish_at, platform: next.platform, show_in_footer: next.show_in_footer,
    show_on_contact: next.show_on_contact, show_in_hero: next.show_in_hero, show_in_header: next.show_in_header,
    is_primary: next.is_primary };
}

function uniqueSlug(base: string, taken: string[]) {
  let slug = base.replace(/_/g, "-");
  for (let index = 2; taken.includes(slug); index += 1) slug = `${base.replace(/_/g, "-")}-${index}`;
  return slug;
}

/** Studio > Profile > Social profiles (phase R2): choose a platform, give a handle or address, choose where it shows. */
export function SocialLinksEditor({ profileId, onConflict }: { profileId: number; onConflict: (unsaved: unknown) => void }) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [rows, setRows] = useState<SocialLinkRow[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<SocialLinkRow | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await studioRequest<{ results: SocialLinkRow[]; platforms: Platform[] }>(`/api/studio/social-links?profile=${profileId}`);
      setRows(data.results.filter((row) => row.status !== "archived"));
      setPlatforms(data.platforms ?? []);
      setLoadError("");
    } catch { setLoadError("Unable to load your social profiles. Check your connection and retry."); }
  }, [profileId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  function open(row: SocialLinkRow | "new") {
    setErrors({}); setMessage("");
    setForm(row === "new" ? EMPTY_FORM : { platform: row.platform, address: row.url, label: row.label,
      show_in_footer: row.show_in_footer, show_on_contact: row.show_on_contact, show_in_hero: row.show_in_hero });
    setEditing(row);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.platform) { setErrors({ platform: ["Choose a platform."] }); return; }
    const address = form.address.trim();
    const target = looksLikeUrl(address) ? { url: address, handle: "" } : { url: "", handle: address };
    await actions.run("save", async () => {
      try {
        if (editing === "new") {
          await studioRequest("/api/studio/social-links", "POST", { profile: profileId, slug: uniqueSlug(form.platform, rows.map((row) => row.slug)),
            platform: form.platform, ...target, label: form.label.trim(), position: rows.length, status: "published", publish_at: null,
            show_in_footer: form.show_in_footer, show_on_contact: form.show_on_contact, show_in_hero: form.show_in_hero });
          toast(`${platformInfo(form.platform).name} added.`);
        } else if (editing) {
          await studioRequest(`/api/studio/social-links/${editing.id}`, "PATCH", { ...patchBody(editing, {
            platform: form.platform, label: form.label.trim(), url: target.url, show_in_footer: form.show_in_footer,
            show_on_contact: form.show_on_contact, show_in_hero: form.show_in_hero }), handle: target.handle });
          toast(`${platformInfo(form.platform).name} updated.`);
        }
        setEditing(null);
        await load();
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) { setEditing(null); onConflict(form); return; }
        if (reason instanceof StudioError && reason.fields) setErrors(reason.fields);
        setMessage("This link could not be saved. Check the highlighted fields.");
      }
    });
  }

  async function update(row: SocialLinkRow, changes: Partial<SocialLinkRow>, success: string) {
    await actions.run(`row-${row.id}`, async () => {
      try {
        await studioRequest(`/api/studio/social-links/${row.id}`, "PATCH", patchBody(row, changes));
        toast(success);
        await load();
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) onConflict(changes);
        else setLoadError("That change could not be saved. Reload and try again.");
      }
    });
  }

  async function move(index: number, direction: -1 | 1) {
    const other = rows[index + direction];
    const row = rows[index];
    if (!other || !row) return;
    await actions.run(`row-${row.id}`, async () => {
      try {
        // Renumber the whole list in its new order, so equal positions from older data cannot tie.
        const ordered = [...rows];
        ordered[index] = other; ordered[index + direction] = row;
        for (const [position, item] of ordered.entries()) {
          if (item.position !== position) await studioRequest(`/api/studio/social-links/${item.id}`, "PATCH", patchBody(item, { position }));
        }
        toast("Order saved.");
        await load();
      } catch { setLoadError("The new order could not be saved. Reload and try again."); await load(); }
    });
  }

  async function remove(row: SocialLinkRow) {
    const name = row.label || platformInfo(row.platform).name;
    if (!(await confirm({ title: `Remove ${name}?`, description: "It disappears from your footer, contact page and home page.",
      confirmLabel: "Remove link", destructive: true }))) return;
    await actions.run(`row-${row.id}`, async () => {
      try {
        await studioRequest(`/api/studio/social-links/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        toast(`${name} removed.`);
        await load();
      } catch (reason) { setLoadError(reason instanceof Error ? reason.message : "Unable to remove this link."); }
    });
  }

  const preview = useMemo(() => channelsFor("footer", rows.filter((row) => row.status === "published").map((row): PublicSocialLink => ({
    label: row.label || platformInfo(row.platform).name, url: row.url, platform: row.platform, primary: row.is_primary,
    placements: PLACEMENT_FIELDS.filter((item) => row[item.field]).map((item) => item.placement) }))), [rows]);

  return <section id="social" aria-labelledby="social-heading" className="scroll-mt-24 grid gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id="social-heading" className="text-2xl font-semibold">Social profiles</h2>
        <p className="ds-muted text-sm">Shown as icons. Email and WhatsApp come from Contact &amp; display below.</p>
      </div>
      <button type="button" className="ds-button ds-button-primary" onClick={() => open("new")}>Add a profile</button>
    </div>
    {loadError && <p role="alert" className="text-sm text-red-700">{loadError}</p>}
    {rows.length === 0 && !loadError && <p className="ds-card ds-muted">No social profiles yet. Add LinkedIn, GitHub, Instagram and more; each appears as its icon.</p>}
    <ul className="grid gap-2" aria-label="Your social profiles">
      {rows.map((row, index) => {
        const info = platformInfo(row.platform);
        const name = row.label || info.name;
        const busy = actions.pending === `row-${row.id}`;
        return <li key={row.id} className="ds-card studio-social-row">
          <span className="studio-social-icon"><BrandIcon icon={info.icon} size={22} /></span>
          <span className="grid min-w-0 gap-1">
            <span className="font-semibold">{name}{row.label && <span className="ds-muted text-sm font-normal"> · {info.name}</span>}</span>
            <a className="ds-link text-sm break-all" href={row.url} target="_blank" rel="noopener noreferrer">{row.url}</a>
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm" role="group" aria-label={`Where ${name} shows`}>
              {PLACEMENT_FIELDS.map((item) => <label key={item.field} className="inline-flex items-center gap-2">
                <input type="checkbox" checked={row[item.field]} disabled={actions.busy}
                  onChange={(event) => void update(row, { [item.field]: event.target.checked },
                    `${name} ${event.target.checked ? "shown" : "hidden"} in ${item.label.toLowerCase()}.`)} />
                {item.label}
              </label>)}
            </span>
          </span>
          <span className="studio-social-actions">
            <button type="button" className="studio-icon-button" disabled={actions.busy || index === 0} onClick={() => void move(index, -1)}
              aria-label={`Move ${name} up`} title="Move up"><ArrowUp aria-hidden="true" size={18} /></button>
            <button type="button" className="studio-icon-button" disabled={actions.busy || index === rows.length - 1} onClick={() => void move(index, 1)}
              aria-label={`Move ${name} down`} title="Move down"><ArrowDown aria-hidden="true" size={18} /></button>
            <button type="button" className="studio-icon-button" disabled={actions.busy} onClick={() => open(row)}
              aria-label={`Edit ${name}`} title="Edit"><Pencil aria-hidden="true" size={18} /></button>
            <BusyButton className="studio-icon-button is-danger" busy={busy} busyText="…" disabled={actions.busy} onClick={() => void remove(row)}
              aria-label={`Remove ${name}`} title="Remove"><Trash2 aria-hidden="true" size={18} /></BusyButton>
          </span>
        </li>;
      })}
    </ul>
    {preview.length > 0 && <div className="studio-social-preview" aria-label="Footer preview">
      <p className="text-sm font-semibold">Footer preview</p>
      <SocialIconRow channels={preview} label="Footer preview icons" className="is-on-primary" />
    </div>}
    <FormDialog open={editing !== null} title={editing === "new" ? "Add a social profile" : "Edit social profile"} error={message || undefined}
      onRequestClose={() => setEditing(null)}>
      {editing !== null && <form onSubmit={save} className="flex flex-col gap-5" aria-label="Social profile">
        <PlatformPicker platforms={platforms} value={form.platform} error={errors.platform?.[0]}
          onChange={(platform) => setForm((current) => ({ ...current, platform }))} />
        {form.platform && <AddressField platform={platforms.find((item) => item.key === form.platform)} value={form.address}
          error={errors.url?.[0] || errors.handle?.[0]} onChange={(address) => setForm((current) => ({ ...current, address }))} />}
        <TextField label="Custom name (optional)" hint={`Shown as the tooltip and to screen readers. Leave empty for “${form.platform ? platformInfo(form.platform).name : "the platform name"}”.`}
          maxLength={80} value={form.label} error={errors.label?.[0]} onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))} />
        <fieldset className="grid gap-3">
          <legend className="font-semibold">Show it in</legend>
          {PLACEMENT_FIELDS.map((item) => <Toggle key={item.field} id={`social-${item.field}`} label={item.label} checked={form[item.field]}
            onChange={(value) => setForm((current) => ({ ...current, [item.field]: value }))} />)}
        </fieldset>
        <div className="studio-dialog-actions">
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setEditing(null)}>Cancel</button>
          <BusyButton type="submit" className="ds-button ds-button-primary" busy={actions.pending === "save"} busyText="Saving…">
            {editing === "new" ? "Add profile" : "Save changes"}</BusyButton>
        </div>
      </form>}
    </FormDialog>
  </section>;
}

/** A searchable grid of platforms (icon + name), grouped. */
function PlatformPicker({ platforms, value, error, onChange }: { platforms: Platform[]; value: string; error?: string; onChange: (key: string) => void }) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const chosen = platforms.find((item) => item.key === value);
  const [browsing, setBrowsing] = useState(!value);
  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = platforms.filter((item) => !needle || item.name.toLowerCase().includes(needle) || item.key.includes(needle));
    const grouped = new Map<string, Platform[]>();
    for (const item of matches) grouped.set(item.group, [...(grouped.get(item.group) ?? []), item]);
    return [...grouped.entries()];
  }, [platforms, query]);
  if (chosen && !browsing) {
    return <div className="grid gap-2">
      <span className="font-semibold">Platform</span>
      <div className="flex flex-wrap items-center gap-3">
        <span className="studio-platform-chosen"><BrandIcon icon={platformInfo(chosen.key).icon} size={22} />{chosen.name}</span>
        <button type="button" className="ds-button ds-button-secondary" onClick={() => setBrowsing(true)}>Change</button>
      </div>
    </div>;
  }
  return <fieldset className="grid gap-3">
    <legend className="font-semibold">Platform</legend>
    <label htmlFor={searchId} className="relative block">
      <span className="sr-only">Search platforms</span>
      <Search aria-hidden="true" size={18} className="studio-search-icon" />
      <input id={searchId} type="search" className="ds-input studio-search-input" placeholder="Search: LinkedIn, GitHub, YouTube…"
        value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
    </label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="studio-platform-groups">
      {groups.length === 0 && <p className="ds-muted text-sm">No platform matches. Choose “Website” or “Other link”.</p>}
      {groups.map(([group, items]) => <div key={group} className="grid gap-2">
        <p className="ds-muted text-xs font-semibold uppercase tracking-wide">{group}</p>
        <div className="studio-platform-grid">
          {items.map((item) => <button key={item.key} type="button" aria-pressed={item.key === value}
            className={item.key === value ? "studio-platform-option is-selected" : "studio-platform-option"}
            onClick={() => { onChange(item.key); setBrowsing(false); }}>
            <BrandIcon icon={platformInfo(item.key).icon} size={20} /><span>{item.name}</span>
          </button>)}
        </div>
      </div>)}
    </div>
  </fieldset>;
}

/** Handle (with the address prefix shown) or a full https address. */
function AddressField({ platform, value, error, onChange }: { platform?: Platform; value: string; error?: string; onChange: (value: string) => void }) {
  const template = platform?.handle_template ?? null;
  const prefix = template ? template.split("{handle}")[0] : "";
  const hint = template
    ? `Type your username (${prefix}…) or paste the full address.`
    : `Paste the full address, starting with https://${platform?.hosts.length ? ` (on ${platform.hosts[0]})` : ""}.`;
  return <TextField label={template ? "Username or address" : "Profile address"} required hint={hint} value={value} error={error}
    placeholder={template ? "your-name" : "https://"} autoComplete="off" onChange={(event) => onChange(event.target.value)} />;
}
