"use client";

import { RotateCcw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BusyButton, TextArea, TextField, useBusyAction } from "@/components/admin/ui/index";
import { SingleProfile } from "@/components/admin/single-profile";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";

type Key = { key: string; group: string; label: string; default: string; max_length: number; kind: "text" | "link" };
type StudioText = { profile: number; revision: number; values: Record<string, string>; keys: Key[]; groups: string[] };

export function SiteTextPage() {
  return <SingleProfile>{(id) => <SiteTextEditor profileId={Number(id)} />}</SingleProfile>;
}

/** Studio ▸ Site ▸ Site text (phase R6): every editable public label, with its default shown until you change it. */
function SiteTextEditor({ profileId }: { profileId: number }) {
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [data, setData] = useState<StudioText | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const loaded = await studioRequest<StudioText>(`/api/studio/site-text?profile=${profileId}`);
      setData(loaded); setValues(loaded.values); setErrors({}); setMessage("");
    } catch { setMessage("Unable to load the site text. Check your connection and retry."); }
  }, [profileId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const changed = useMemo(() => {
    if (!data) return false;
    const clean = (record: Record<string, string>) => JSON.stringify(Object.fromEntries(Object.entries(record)
      .map(([key, value]) => [key, value.trim()]).filter(([, value]) => value).sort()));
    return clean(data.values) !== clean(values);
  }, [data, values]);
  if (message && !data) return <p role="alert" className="ds-card">{message}</p>;
  if (!data) return <p role="status" className="ds-muted">Loading the site text…</p>;

  const needle = query.trim().toLowerCase();
  const visible = data.keys.filter((item) => !needle || [item.label, item.default, values[item.key] ?? "", item.group]
    .some((text) => text.toLowerCase().includes(needle)));
  const customised = Object.values(values).filter((value) => value.trim()).length;

  async function save() {
    if (!data) return;
    await actions.run("save", async () => {
      try {
        const saved = await studioRequest<StudioText>("/api/studio/site-text", "POST", { profile: profileId, expected_revision: data.revision, values });
        setData(saved); setValues(saved.values); setErrors({}); setMessage("");
        toast("Site text saved. Every page uses the new wording now.");
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) setMessage("The site text was changed in another window. Reload to see the latest version.");
        else if (reason instanceof StudioError && reason.fields) { setErrors(reason.fields); setMessage("Not saved. Fix the fields marked below."); }
        else setMessage("Not saved. Check your connection and retry.");
      }
    });
  }

  return <div className="grid gap-8">
    <header className="studio-appearance-header">
      <div>
        <h1 className="text-3xl font-semibold">Site text</h1>
        <p className="ds-muted">Change the wording of buttons, page titles and intros. An empty field uses the default shown in grey.
          {customised > 0 && <> {customised} customised.</>}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {changed && <span className="studio-badge is-warning">Unsaved changes</span>}
        <button type="button" className="ds-button ds-button-secondary" disabled={!changed || actions.busy}
          onClick={() => { setValues(data.values); setErrors({}); setMessage(""); }}>Discard</button>
        <BusyButton className="ds-button ds-button-primary" busy={actions.pending === "save"} busyText="Saving…" disabled={!changed}
          onClick={() => void save()}>Save</BusyButton>
      </div>
    </header>
    {message && <p role="alert" className="ds-card text-red-700">{message}</p>}
    <label className="relative block max-w-xl">
      <span className="sr-only">Find text</span>
      <Search aria-hidden="true" size={18} className="studio-search-icon" />
      <input type="search" className="ds-input studio-search-input" placeholder="Find text, for example “Explore my work”"
        value={query} onChange={(event) => setQuery(event.target.value)} />
    </label>
    {visible.length === 0 && <p className="ds-muted">No text matches “{query}”.</p>}
    {data.groups.map((group) => {
      const items = visible.filter((item) => item.group === group);
      if (!items.length) return null;
      const id = `text-${group.toLowerCase().replace(/[^a-z]+/g, "-")}`;
      return <section key={group} aria-labelledby={id} className="ds-card grid gap-5">
        <h2 id={id} className="text-xl font-semibold">{group}</h2>
        <div className="studio-colour-grid">
          {items.map((item) => {
            const value = values[item.key] ?? "";
            const Field = item.max_length > 120 ? TextArea : TextField;
            return <div key={item.key} className="grid gap-1">
              <Field id={`copy-${item.key}`} label={item.label} placeholder={item.default} maxLength={item.max_length}
                hint={item.kind === "link" ? "A path on this site (/…), an https:// address, mailto: or tel:." : `${value.length}/${item.max_length}`}
                error={errors[item.key]?.[0]} value={value}
                onChange={(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((current) => ({ ...current, [item.key]: event.target.value }))} />
              {value.trim() && <button type="button" className="ds-link inline-flex items-center gap-1 justify-self-start text-sm"
                onClick={() => setValues((current) => { const next = { ...current }; delete next[item.key]; return next; })}>
                <RotateCcw aria-hidden="true" size={14} />Use the default<span className="sr-only"> for {item.label}</span></button>}
            </div>;
          })}
        </div>
      </section>;
    })}
    {errors.values && <ul role="alert" className="ds-card text-sm text-red-700">{errors.values.map((item) => <li key={item}>{item}</li>)}</ul>}
  </div>;
}
