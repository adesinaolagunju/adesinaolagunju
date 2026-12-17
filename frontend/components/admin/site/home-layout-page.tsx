"use client";

import { ArrowDown, ArrowUp, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BusyButton, Select, TextArea, TextField, Toggle, useBusyAction } from "@/components/admin/ui/index";
import { SingleProfile } from "@/components/admin/single-profile";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";

type Section = { kind: string; enabled: boolean; title: string; intro: string; limit?: number; source?: string };
type Kind = { kind: string; name: string; default_title: string; limit: [number, number, number] | null; sources: string[]; has_content: boolean };
type Preset = { key: string; name: string; description: string; sections: Section[] };
type StudioLayout = {
  profile: number; revision: number; sections: Section[]; kinds: Kind[]; presets: Preset[]; closing_invitation: string;
  counts: { featured_projects: number; featured_articles: number; featured_photos: number };
};

const SOURCE_LABEL: Record<string, string> = { featured: "Featured items", latest: "Newest first" };
const COUNT_LABEL: Record<string, string> = {
  featured_work: "Case studies to show", journey: "Milestones to show", insights: "Articles to show", initiatives: "Initiatives to show",
  services: "Services to show", skills: "Skill groups to show", certifications: "Certificates to show", gallery: "Photos to show",
  testimonials: "Testimonials to show", stats: "Stats to show",
};

export function HomeLayoutPage() {
  return <SingleProfile>{(id) => <HomeLayoutEditor profileId={Number(id)} />}</SingleProfile>;
}

function HomeLayoutEditor({ profileId }: { profileId: number }) {
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [data, setData] = useState<StudioLayout | null>(null);
  const [sections, setSections] = useState<Section[] | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const loaded = await studioRequest<StudioLayout>(`/api/studio/home-layout?profile=${profileId}`);
      setData(loaded); setSections(loaded.sections); setProblems([]); setMessage("");
    } catch { setMessage("Unable to load the home page layout. Check your connection and retry."); }
  }, [profileId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const dirty = useMemo(() => Boolean(data && sections && JSON.stringify(data.sections) !== JSON.stringify(sections)), [data, sections]);
  if (message && !data) return <p role="alert" className="ds-card">{message}</p>;
  if (!data || !sections) return <p role="status" className="ds-muted">Loading the home page layout…</p>;
  const kinds = new Map(data.kinds.map((kind) => [kind.kind, kind]));

  function update(index: number, change: Partial<Section>) {
    setSections((current) => current && current.map((item, at) => at === index ? { ...item, ...change } : item));
  }
  function move(index: number, direction: -1 | 1) {
    setSections((current) => {
      if (!current) return current;
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  function featuredHint(kind: string): string {
    if (!data) return "";
    const count = kind === "featured_work" ? data.counts.featured_projects : kind === "insights" ? data.counts.featured_articles
      : kind === "gallery" ? data.counts.featured_photos : null;
    if (count === null) return "";
    const noun = kind === "featured_work" ? "case stud" : kind === "insights" ? "article" : "photo";
    const label = kind === "featured_work" ? (count === 1 ? "case study" : "case studies") : `${noun}${count === 1 ? "" : "s"}`;
    return `You have ${count} featured ${label}. Mark more as featured in their editor, or choose “Newest first”.`;
  }

  async function save() {
    if (!sections || !data) return;
    await actions.run("save", async () => {
      try {
        const saved = await studioRequest<StudioLayout>("/api/studio/home-layout", "POST", { profile: profileId, expected_revision: data.revision, sections });
        setData(saved); setSections(saved.sections); setProblems([]); setMessage("");
        toast("Home page saved. Your site uses this layout now.");
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) setMessage("The layout was changed in another window. Reload to see the latest version.");
        else if (reason instanceof StudioError && reason.fields?.sections) { setProblems(reason.fields.sections); setMessage("Not saved. Fix the problems shown below."); }
        else setMessage("Not saved. Check your connection and retry.");
      }
    });
  }

  const shown = sections.filter((item) => item.enabled).length;
  return <div className="grid gap-8">
    <header className="studio-appearance-header">
      <div>
        <h1 className="text-3xl font-semibold">Home page</h1>
        <p className="ds-muted">Choose which blocks your home page shows, in what order, and their titles. Your name and photo (the hero) always come first.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {dirty && <span className="studio-badge is-warning">Unsaved changes</span>}
        <a className="ds-button ds-button-secondary inline-flex items-center gap-2" href="/" target="_blank" rel="noopener noreferrer">
          View home page<ExternalLink aria-hidden="true" size={16} /></a>
        <button type="button" className="ds-button ds-button-secondary" disabled={!dirty || actions.busy}
          onClick={() => { setSections(data.sections); setProblems([]); setMessage(""); }}>Discard</button>
        <BusyButton className="ds-button ds-button-primary" busy={actions.pending === "save"} busyText="Saving…" disabled={!dirty}
          onClick={() => void save()}>Save</BusyButton>
      </div>
    </header>
    {message && <p role="alert" className="ds-card text-red-700">{message}</p>}
    {problems.length > 0 && <ul role="alert" className="ds-card grid gap-1 text-sm text-red-700">{problems.map((item) => <li key={item}>{item}</li>)}</ul>}

    <section aria-labelledby="presets-heading" className="grid gap-3">
      <h2 id="presets-heading" className="text-xl font-semibold">Start from a layout</h2>
      <div className="studio-preset-grid">
        {data.presets.map((preset) => <button key={preset.key} type="button" className="studio-preset"
          onClick={() => setSections(preset.sections)}>
          <span className="studio-preset-name">{preset.name}</span>
          <span className="ds-muted text-sm">{preset.description}</span>
        </button>)}
      </div>
      <p className="ds-muted text-sm">A layout only fills in the list below. Nothing changes on your site until you save.</p>
    </section>

    <section aria-labelledby="blocks-heading" className="grid gap-3">
      <h2 id="blocks-heading" className="text-xl font-semibold">Blocks <span className="ds-muted text-base font-normal">({shown} shown)</span></h2>
      <ol className="grid gap-2" aria-label="Home page blocks">
        {sections.map((item, index) => {
          const kind = kinds.get(item.kind);
          if (!kind) return null;
          return <li key={item.kind} className={item.enabled ? "ds-card studio-menu-row" : "ds-card studio-menu-row is-off"}>
            <span className="studio-menu-order">
              <button type="button" className="studio-icon-button" disabled={index === 0} onClick={() => move(index, -1)}
                aria-label={`Move ${kind.name} up`} title="Move up"><ArrowUp aria-hidden="true" size={16} /></button>
              <button type="button" className="studio-icon-button" disabled={index === sections.length - 1} onClick={() => move(index, 1)}
                aria-label={`Move ${kind.name} down`} title="Move down"><ArrowDown aria-hidden="true" size={16} /></button>
            </span>
            <span className="studio-menu-fields">
              <span className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex flex-wrap items-center gap-2"><strong>{kind.name}</strong>
                  {!kind.has_content && <span className="studio-badge is-warning">{kind.kind === "testimonials"
                    ? "Switch on Testimonials in Features and publish one: hidden on the site until then"
                    : kind.kind === "stats" ? "Add numbers in More content ▸ Stats: hidden on the site until then"
                    : "Nothing published yet: hidden on the site"}</span>}</span>
                <Toggle id={`block-${item.kind}`} label={`Show ${kind.name.toLowerCase()}`} checked={item.enabled}
                  onChange={(value) => update(index, { enabled: value })} />
              </span>
              {item.enabled && <>
                <span className="studio-menu-inputs">
                  {item.kind !== "highlights" && <TextField label="Title" maxLength={120}
                    placeholder={kind.default_title || data.closing_invitation || "Have a project or an idea to discuss?"}
                    hint={item.kind === "closing" ? "Leave empty to use the closing invitation from your profile." : "Leave empty for the default title."}
                    value={item.title} onChange={(event) => update(index, { title: event.target.value })} />}
                  {kind.limit && <TextField label={COUNT_LABEL[item.kind] ?? "Items to show"} type="number" min={kind.limit[0]} max={kind.limit[1]}
                    value={String(item.limit ?? kind.limit[2])}
                    onChange={(event) => update(index, { limit: Math.min(kind.limit![1], Math.max(kind.limit![0], Number(event.target.value) || kind.limit![0])) })} />}
                  {kind.sources.length > 0 && <Select label="Which ones" value={item.source ?? kind.sources[0]}
                    hint={item.source !== "latest" ? featuredHint(item.kind) : undefined}
                    onChange={(event) => update(index, { source: event.target.value })}>
                    {kind.sources.map((source) => <option key={source} value={source}>{SOURCE_LABEL[source] ?? source}</option>)}
                  </Select>}
                </span>
                {item.kind !== "highlights" && <TextArea label="Intro line (optional)" maxLength={300} rows={2} value={item.intro}
                  onChange={(event) => update(index, { intro: event.target.value })} />}
              </>}
            </span>
          </li>;
        })}
      </ol>
    </section>
  </div>;
}
