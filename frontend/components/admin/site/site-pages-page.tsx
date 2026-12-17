"use client";

import { ExternalLink, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { BusyButton, TextArea, TextField, Toggle, useBusyAction } from "@/components/admin/ui/index";
import { SingleProfile } from "@/components/admin/single-profile";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";
import { sanitizeDocument, type TiptapDocument } from "@/lib/writing";

type Kind = "now" | "uses" | "press";
type Page = { kind: Kind; enabled: boolean; title: string; intro: string; body: TiptapDocument; meta_description: string; revision: number; updated_at: string | null };
type StudioPages = { profile: number; pages: Page[]; paths: Record<Kind, string> };

const TAB_LABEL: Record<Kind, string> = { now: "Now", uses: "Uses", press: "Press kit" };
const HELP: Record<Kind, string> = {
  now: "What you are focused on at the moment: projects, learning, where you are. Update it every month or two.",
  uses: "The tools you work with: hardware, editor, apps, services. Developers and learners like this page.",
  press: "For journalists and event organisers: a short and a long biography, links to photos, and facts about you.",
};
const STALE_DAYS = 60;

export function SitePagesPage() {
  return <SingleProfile>{(id) => <SitePagesEditor profileId={Number(id)} />}</SingleProfile>;
}

function SitePagesEditor({ profileId }: { profileId: number }) {
  const [data, setData] = useState<StudioPages | null>(null);
  const [tab, setTab] = useState<Kind>("now");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    try { setData(await studioRequest<StudioPages>(`/api/studio/site-pages?profile=${profileId}`)); setMessage(""); }
    catch { setMessage("Unable to load your pages. Check your connection and retry."); }
  }, [profileId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  if (message && !data) return <p role="alert" className="ds-card">{message}</p>;
  if (!data) return <p role="status" className="ds-muted">Loading your pages…</p>;
  const page = data.pages.find((item) => item.kind === tab)!;
  return <div className="grid gap-8">
    <header>
      <h1 className="text-3xl font-semibold">Pages</h1>
      <p className="ds-muted">Simple pages for your site. Each stays hidden until you switch it on; then it appears in your footer menu
        (move it to the header in Header &amp; footer).</p>
    </header>
    <div className="ds-tabs" role="tablist" aria-label="Pages">
      {data.pages.map((item) => <button key={item.kind} type="button" role="tab" id={`page-tab-${item.kind}`} aria-selected={tab === item.kind}
        aria-controls="page-panel" className="ds-tab" onClick={() => setTab(item.kind)}>
        {TAB_LABEL[item.kind]}{item.enabled ? " · on" : ""}</button>)}
    </div>
    <section role="tabpanel" id="page-panel" aria-labelledby={`page-tab-${tab}`}>
      <PageForm key={`${page.kind}-${page.revision}`} profileId={profileId} page={page} path={data.paths[page.kind]} onSaved={setData} />
    </section>
  </div>;
}

function PageForm({ profileId, page, path, onSaved }: { profileId: number; page: Page; path: string; onSaved: (data: StudioPages) => void }) {
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [form, setForm] = useState(page);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState("");
  const [now] = useState(() => Date.now());
  const days = page.updated_at ? Math.floor((now - new Date(page.updated_at).getTime()) / 86_400_000) : null;

  function set<K extends keyof Page>(key: K, value: Page[K]) { setForm((current) => ({ ...current, [key]: value })); setDirty(true); }

  async function save() {
    await actions.run("save", async () => {
      try {
        const saved = await studioRequest<StudioPages>("/api/studio/site-pages", "POST", {
          profile: profileId, kind: form.kind, expected_revision: page.revision, enabled: form.enabled, title: form.title,
          intro: form.intro, body: sanitizeDocument(form.body), meta_description: form.meta_description });
        setDirty(false); setErrors({}); setMessage("");
        toast(`${TAB_LABEL[form.kind]} saved.${form.enabled ? " It is on your site." : " It is hidden from your site."}`);
        onSaved(saved);
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) setMessage("This page was changed in another window. Reload to see the latest version.");
        else if (reason instanceof StudioError && reason.fields) { setErrors(reason.fields); setMessage("Not saved. Fix the fields marked below."); }
        else setMessage("Not saved. Check your connection and retry.");
      }
    });
  }

  return <div className="grid gap-6">
    <p className="ds-muted">{HELP[form.kind]}</p>
    {form.kind === "now" && page.enabled && days !== null && days > STALE_DAYS && <p className="studio-note" role="status">
      <TriangleAlert aria-hidden="true" size={18} />Last updated {days} days ago. Visitors read this page as current; consider an update.</p>}
    {message && <p role="alert" className="ds-card text-red-700">{message}</p>}
    <div className="ds-card grid gap-5">
      <Toggle id={`enabled-${form.kind}`} label="Show this page on the site" hint={`Address: ${path}. Hidden pages return “not found”.`}
        checked={form.enabled} onChange={(value) => set("enabled", value)} />
      <TextField label="Title" required maxLength={120} value={form.title} error={errors.title?.[0]} onChange={(event) => set("title", event.target.value)} />
      <TextArea label="Intro (optional)" maxLength={300} rows={2} value={form.intro} error={errors.intro?.[0]} onChange={(event) => set("intro", event.target.value)} />
      <div className="grid gap-2">
        <span className="ds-label">Page text</span>
        <RichTextEditor value={form.body} resetKey={page.revision} autosave={dirty ? "dirty" : "saved"}
          onChange={(document) => set("body", document)} onError={(text) => setMessage(text)} />
        {errors.body && <p className="text-sm text-red-700">{errors.body[0]}</p>}
      </div>
      <TextArea label="Search description (optional)" hint="Shown by search engines. Leave empty to use the start of the page text." maxLength={300} rows={2}
        value={form.meta_description} error={errors.meta_description?.[0]} onChange={(event) => set("meta_description", event.target.value)} />
      <div className="flex flex-wrap items-center gap-3">
        <BusyButton className="ds-button ds-button-primary" busy={actions.pending === "save"} busyText="Saving…" disabled={!dirty} onClick={() => void save()}>Save</BusyButton>
        {page.enabled && <a className="ds-button ds-button-secondary inline-flex items-center gap-2" href={path} target="_blank" rel="noopener noreferrer">
          View page<ExternalLink aria-hidden="true" size={16} /></a>}
        {page.updated_at && <span className="ds-muted text-sm">Last saved {new Date(page.updated_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>}
      </div>
    </div>
  </div>;
}
