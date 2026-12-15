"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { BusyButton, FormDialog, DateWithPrecision, ImageField, MoreOptions, Select, SlugField, TextArea, TextField, Toggle, useBusyAction, type DateValue, type DatePrecision } from "@/components/admin/ui/index";
import { slugify, uniqueSlug } from "@/lib/slug";
import { ContactDisplay } from "@/components/admin/contact/contact-display";
import { InfluencesEditor } from "@/components/admin/influences/influences-editor";
import { useStudioToast } from "@/components/admin/studio-shell";
import type { MediaAsset } from "@/components/admin/media-library";
import { studioRequest, StudioError } from "@/lib/studio-client";

type Profile = { id: number; slug: string; display_name: string; headline: string; bio: string; brand_statement: string; highlights: string; closing_invitation: string; status: string; revision: number;
  portrait?: MediaAsset | null };
type Kind = "chapter" | "milestone" | "philosophy" | "value" | "mission" | "vision" | "pillar" | "acknowledgement";
type Section = { id: number; profile: number; kind: Kind; slug: string; title: string; body: string; position: number;
  is_private: boolean; status: string; revision: number; publish_at?: string | null;
  date_precision?: DatePrecision; year?: number | null; month?: number | null; day?: number | null };
type SectionForm = { kind: Kind; title: string; body: string; slug: string; manual: boolean; is_private: boolean; status: string; date: DateValue };

const SECTION_KINDS: { id: string; label: string; kinds: Kind[] }[] = [
  { id: "story", label: "Story", kinds: ["chapter"] },
  { id: "timeline", label: "Timeline", kinds: ["milestone"] },
  { id: "philosophy", label: "Philosophy", kinds: ["philosophy", "mission", "vision", "value"] },
  { id: "pillars", label: "Pillars", kinds: ["pillar"] },
];
const SECTION_LABEL: Record<Kind, string> = { chapter: "Chapter", milestone: "Milestone", philosophy: "Philosophy", value: "Core value",
  mission: "Mission", vision: "Vision", pillar: "Pillar", acknowledgement: "Acknowledgement" };
/** Philosophy entries have no title field: their heading is the kind's own name (matches the public About labels). */
const PHILOSOPHY_TITLE: Partial<Record<Kind, string>> = { philosophy: "Philosophy", mission: "Mission", vision: "Vision", value: "Value" };

const NO_DATE: DateValue = { precision: "", year: null, month: null, day: null };

/** Single-profile guard: the Studio manages one profile. With none, a one-time form creates it. */
export function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const data = await studioRequest<{ results: Profile[] }>("/api/studio/profiles");
      // The list carries only a summary. The editor needs the full record, or its fields would open empty.
      const first = data.results[0];
      setProfile(first ? await studioRequest<Profile>(`/api/studio/profiles/${first.id}`) : null);
      setError("");
    } catch { setError("Unable to load your profile. Check your connection and retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  if (error) return <p role="alert" className="ds-card">{error}</p>;
  if (profile === undefined) return <p role="status" className="ds-muted">Loading your profile…</p>;
  if (profile === null) return <CreateProfile onCreated={load} />;
  return <ConfirmProvider><ProfileEditor profile={profile} onChanged={load} /></ConfirmProvider>;
}

function CreateProfile({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [manual, setManual] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState("");
  const actions = useBusyAction();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await actions.run("create", async () => {
      try {
        await studioRequest("/api/studio/profiles", "POST", { display_name: name, slug, status: "draft" });
        onCreated();
      } catch (reason) {
        if (reason instanceof StudioError && reason.fields) setErrors(reason.fields);
        setMessage("Unable to create the profile. Check the highlighted fields.");
      }
    });
  }
  return <section className="ds-card grid max-w-xl gap-5">
    <h1 className="text-2xl font-semibold">Create your profile</h1>
    <p className="ds-muted">Your site has one profile. You can add the rest of its content afterwards.</p>
    <form onSubmit={submit} className="grid gap-5">
      <TextField label="Display name" required maxLength={150} value={name} error={errors.display_name?.[0]} onChange={(event) => setName(event.target.value)} />
      <SlugField title={name} value={slug} manual={manual} error={errors.slug?.[0]} onChange={(value, isManual) => { setSlug(value); setManual(isManual); }} />
      {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
      <div><BusyButton type="submit" className="ds-button ds-button-primary" busy={actions.pending === "create"} busyText="Creating…">Create profile</BusyButton></div>
    </form>
  </section>;
}

function ProfileEditor({ profile, onChanged }: { profile: Profile; onChanged: () => void }) {
  const toast = useStudioToast();
  const [conflict, setConflict] = useState<unknown>(null);
  return <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
    <nav aria-label="Profile sections" className="flex flex-wrap gap-3 text-sm lg:sticky lg:top-4 lg:flex-col lg:self-start">
      {["basics", "story", "timeline", "philosophy", "pillars", "influences", "social", "contact"].map((item) => <a key={item} className="ds-link capitalize" href={`#${item}`}>{item === "contact" ? "Contact & display" : item === "social" ? "Social links" : item}</a>)}
    </nav>
    <div className="grid gap-12">
      <h1 className="text-3xl font-semibold">Profile</h1>
      <BasicsSection profile={profile} onSaved={(message) => { toast(message); onChanged(); }} onConflict={setConflict} />
      {SECTION_KINDS.map((group) => <IdentitySections key={group.id} id={group.id} title={group.label} kinds={group.kinds} profileId={profile.id}
        onConflict={setConflict} />)}
      <section id="influences" aria-labelledby="influences-heading" className="scroll-mt-24 grid gap-4">
        <h2 id="influences-heading" className="text-2xl font-semibold">Influences</h2>
        <p className="ds-muted text-sm">Influence does not imply endorsement.</p>
        <InfluencesEditor />
      </section>
      <SocialLinks profileId={profile.id} onConflict={setConflict} />
      <section id="contact" aria-labelledby="contact-heading" className="scroll-mt-24 grid gap-4">
        <h2 id="contact-heading" className="text-2xl font-semibold">Contact &amp; display</h2>
        <p className="ds-muted text-sm">Public email, WhatsApp, location, what is shown on the site, and the résumé PDF.</p>
        <ContactDisplay profileId={String(profile.id)} />
      </section>
    </div>
    <ConflictDialog open={conflict !== null} unsaved={conflict} onReload={() => { setConflict(null); onChanged(); }} onClose={() => setConflict(null)} />
  </div>;
}

function BasicsSection({ profile, onSaved, onConflict }: { profile: Profile; onSaved: (message: string) => void; onConflict: (unsaved: unknown) => void }) {
  const [values, setValues] = useState({ display_name: profile.display_name, headline: profile.headline, bio: profile.bio, slug: profile.slug,
    brand_statement: profile.brand_statement ?? "", highlights: profile.highlights ?? "", closing_invitation: profile.closing_invitation ?? "" });
  const [portrait, setPortrait] = useState<MediaAsset | null>(profile.portrait ?? null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const actions = useBusyAction();
  const busy = actions.pending === "save";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await actions.run("save", async () => {
      try {
        await studioRequest(`/api/studio/profiles/${profile.id}`, "PATCH", { display_name: values.display_name, headline: values.headline, bio: values.bio,
          brand_statement: values.brand_statement, highlights: values.highlights, closing_invitation: values.closing_invitation, expected_revision: profile.revision });
        setErrors({});
        onSaved("Basics saved.");
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) onConflict({ ...values });
        else if (reason instanceof StudioError && reason.fields) setErrors(reason.fields);
        else setErrors({ form: ["Unable to save. Please retry."] });
      }
    });
  }
  async function setPortraitAsset(asset: MediaAsset | null) {
    await actions.run("portrait", async () => {
      try {
        await studioRequest(`/api/studio/profiles/${profile.id}`, "POST", { asset_id: asset?.id ?? null, expected_revision: profile.revision });
        setPortrait(asset);
        onSaved(asset ? "Portrait updated." : "Portrait removed.");
      } catch (reason) {
        setErrors({ portrait: [reason instanceof Error ? reason.message : "Unable to update the portrait."] });
      }
    });
  }
  return <section id="basics" aria-labelledby="basics-heading" className="scroll-mt-24 grid gap-5">
    <h2 id="basics-heading" className="text-2xl font-semibold">Basics</h2>
    <form onSubmit={save} className="grid max-w-2xl gap-5">
      <TextField label="Display name" required maxLength={150} value={values.display_name} error={errors.display_name?.[0]} onChange={(event) => setValues({ ...values, display_name: event.target.value })} />
      <TextField label="Headline" maxLength={250} value={values.headline} error={errors.headline?.[0]} onChange={(event) => setValues({ ...values, headline: event.target.value })} />
      <TextArea label="Short bio" value={values.bio} error={errors.bio?.[0]} onChange={(event) => setValues({ ...values, bio: event.target.value })} />
      <TextArea label="Brand statement" hint="Up to three short lines, one per row. Shown on the home page. Verified facts only; no invented numbers." value={values.brand_statement}
        error={errors.brand_statement?.[0]} onChange={(event) => setValues({ ...values, brand_statement: event.target.value })} />
      <TextArea label="Highlights" hint="Up to five verified facts, one per line. Shown as a short strip on the home page." value={values.highlights}
        error={errors.highlights?.[0]} onChange={(event) => setValues({ ...values, highlights: event.target.value })} />
      <TextField label="Closing invitation" hint="One line at the end of the home page. Leave empty for the default." maxLength={200} value={values.closing_invitation}
        error={errors.closing_invitation?.[0]} onChange={(event) => setValues({ ...values, closing_invitation: event.target.value })} />
      <ImageField id="profile-portrait" label="Portrait" value={portrait} onChange={(asset) => void setPortraitAsset(asset)} error={errors.portrait?.[0]} />
      {errors.form && <p role="alert" className="text-sm text-red-700">{errors.form[0]}</p>}
      <div><BusyButton type="submit" className="ds-button ds-button-primary" busy={busy} busyText="Saving…">Save basics</BusyButton></div>
    </form>
  </section>;
}

function IdentitySections({ id, title, kinds, profileId, onConflict }: { id: string; title: string; kinds: Kind[]; profileId: number; onConflict: (unsaved: unknown) => void }) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [items, setItems] = useState<Section[]>([]);
  const [editing, setEditing] = useState<Section | "new" | null>(null);
  const [form, setForm] = useState<SectionForm>({ kind: kinds[0], title: "", body: "", slug: "", manual: false, is_private: true, status: "draft", date: NO_DATE });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const actions = useBusyAction();
  const load = useCallback(async () => {
    const data = await studioRequest<{ results: Section[] }>(`/api/studio/identity?profile=${profileId}`);
    setItems(data.results.filter((item) => kinds.includes(item.kind)).sort((a, b) => a.position - b.position || a.id - b.id));
  }, [profileId, kinds]);
  useEffect(() => { void Promise.resolve().then(load).catch(() => setErrors({ list: ["Unable to load these sections."] })); }, [load]);

  function open(item: Section | "new") {
    setEditing(item);
    setErrors({});
    setForm(item === "new"
      ? { kind: kinds[0], title: "", body: "", slug: "", manual: false, is_private: true, status: "draft", date: NO_DATE }
      : { kind: item.kind, title: item.title, body: item.body, slug: item.slug, manual: true, is_private: item.is_private, status: item.status,
          date: { precision: item.date_precision ?? "", year: item.year ?? null, month: item.month ?? null, day: item.day ?? null } });
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await actions.run("save", () => saveSection());
  }
  async function saveSection() {
    const isNew = editing === "new" || editing === null;
    const timeline = form.kind === "milestone";
    const common = { is_private: form.is_private, status: form.status };
    let payload: Record<string, unknown>;
    if (timeline) {
      // A timeline entry is a dated milestone: its name is the title, and the date is always sent so it can be cleared.
      payload = { ...common, title: form.title, slug: form.slug, date_precision: form.date.precision,
        year: form.date.year, month: form.date.month, day: form.date.day };
    } else if (!PHILOSOPHY_TITLE[form.kind]) {
      // Story and pillars have their own title.
      payload = { ...common, title: form.title, body: form.body, slug: form.slug };
    } else if (isNew) {
      // Philosophy: no title field. The heading and the slug come from the kind's name.
      const heading = PHILOSOPHY_TITLE[form.kind]!;
      const taken = items.filter((item) => item.kind === form.kind).map((item) => item.slug);
      payload = { ...common, body: form.body, title: heading, slug: uniqueSlug(slugify(heading), taken) };
    } else {
      // Kind is fixed once a section exists; the API rejects any PATCH that carries it. The slug is kept as saved.
      payload = { ...common, body: form.body };
    }
    try {
      if (editing && editing !== "new") await studioRequest(`/api/studio/identity/${editing.id}`, "PATCH", { ...payload, expected_revision: editing.revision });
      else await studioRequest("/api/studio/identity", "POST", { ...payload, kind: form.kind, profile: profileId, position: items.length });
      setEditing(null);
      toast("Section saved.");
      await load();
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) onConflict({ ...form });
      else if (reason instanceof StudioError && reason.fields) setErrors(reason.fields);
      else setErrors({ form: ["Unable to save this section."] });
    }
  }
  async function remove(item: Section) {
    if (!(await confirm({ title: `Delete “${item.title}”?`, description: "The section is removed permanently. Public pages stop showing it at once.", confirmLabel: "Delete section", destructive: true }))) return;
    await actions.run(`delete-${item.id}`, async () => {
      try {
        await studioRequest(`/api/studio/identity/${item.id}`, "DELETE", { expected_revision: item.revision, permanent: true, confirm: true });
        toast("Section deleted.");
        await load();
      } catch (reason) { setErrors({ list: [reason instanceof Error ? reason.message : "Unable to delete this section."] }); }
    });
  }
  async function move(index: number, direction: -1 | 1) {
    const next = [...items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await actions.run(`move-${items[index].id}`, async () => {
      await studioRequest("/api/studio/identity/reorder", "POST", { profile: profileId, kind: next[0].kind, items: next.map((entry) => ({ id: entry.id, revision: entry.revision })) });
      await load();
    });
  }
  return <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 grid gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id={`${id}-heading`} className="text-2xl font-semibold">{title}</h2>
      <button type="button" className="ds-button ds-button-secondary" onClick={() => open("new")}>Add {title.toLowerCase()}</button>
    </div>
    {errors.list && <p role="alert" className="text-sm text-red-700">{errors.list[0]}</p>}
    {items.length === 0 && editing === null && <p className="ds-muted">Nothing here yet.</p>}
    <ol className="grid gap-2">{items.map((item, index) => <li key={item.id} className="ds-card flex flex-wrap items-center justify-between gap-3">
      <span><span className="font-medium">{item.title}</span> <span className="ds-muted text-sm">· {SECTION_LABEL[item.kind]} · {item.status}{item.is_private ? " · private" : ""}</span></span>
      <span className="flex flex-wrap gap-2">
        <button type="button" className="ds-link text-sm" onClick={() => open(item)}>Edit<span className="sr-only"> {item.title}</span></button>
        <BusyButton className="ds-link text-sm" disabled={index === 0 || actions.busy} busy={actions.pending === `move-${item.id}`} busyText="Moving…" onClick={() => void move(index, -1)}>Move up<span className="sr-only"> {item.title}</span></BusyButton>
        <BusyButton className="ds-link text-sm" disabled={index === items.length - 1 || actions.busy} busy={actions.pending === `move-${item.id}`} busyText="Moving…" onClick={() => void move(index, 1)}>Move down<span className="sr-only"> {item.title}</span></BusyButton>
        <BusyButton className="ds-link text-sm text-red-700" busy={actions.pending === `delete-${item.id}`} busyText="Deleting…" disabled={actions.busy} onClick={() => void remove(item)}>Delete<span className="sr-only"> {item.title}</span></BusyButton>
      </span>
    </li>)}</ol>
    <FormDialog open={editing !== null} title={editing === "new" ? `Add ${title.toLowerCase()}` : "Edit section"} onRequestClose={() => setEditing(null)}>
    {editing !== null && <form onSubmit={save} className="flex flex-col gap-5" aria-label={`${title} section form`}>
      {kinds.length > 1 && editing === "new" && <Select label="Type" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as Kind })}>
        {kinds.map((kind) => <option key={kind} value={kind}>{SECTION_LABEL[kind]}</option>)}</Select>}
      {form.kind === "milestone" ? <>
        <DateWithPrecision label="Date" hint="Optional. Milestones are ordered by date."
          value={form.date} error={errors.year?.[0] ?? errors.month?.[0] ?? errors.day?.[0] ?? errors.date_precision?.[0]}
          onChange={(date) => setForm({ ...form, date })} />
        <TextField label="Milestone" required maxLength={200} value={form.title} error={errors.title?.[0]}
          onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <MoreOptions>
          <SlugField title={form.title} value={form.slug} manual={form.manual} error={errors.slug?.[0]} onChange={(value, manual) => setForm({ ...form, slug: value, manual })} />
        </MoreOptions>
      </> : PHILOSOPHY_TITLE[form.kind] ? <>
        <TextArea label="Text" value={form.body} error={errors.body?.[0]} onChange={(event) => setForm({ ...form, body: event.target.value })} />
      </> : <>
        <TextField label="Title" required maxLength={200} value={form.title} error={errors.title?.[0]}
          onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <TextArea label="Text" value={form.body} error={errors.body?.[0]} onChange={(event) => setForm({ ...form, body: event.target.value })} />
        <MoreOptions>
          <SlugField title={form.title} value={form.slug} manual={form.manual} error={errors.slug?.[0]} onChange={(value, manual) => setForm({ ...form, slug: value, manual })} />
        </MoreOptions>
      </>}
      <Toggle label="Private (never shown on the public site)" checked={form.is_private} onChange={(value) => setForm({ ...form, is_private: value })} />
      <Select label="Status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
        <option value="draft">Draft</option><option value="published">Published</option>
      </Select>
      {errors.form && <p role="alert" className="text-sm text-red-700">{errors.form[0]}</p>}
      <div className="studio-dialog-actions">
        <button type="button" className="ds-button ds-button-secondary" onClick={() => setEditing(null)} disabled={actions.pending === "save"}>Cancel</button>
        <BusyButton type="submit" className="ds-button ds-button-primary" busy={actions.pending === "save"} busyText="Saving…" disabled={actions.busy}>Save section</BusyButton>
      </div>
    </form>}
    </FormDialog>
  </section>;
}

function SocialLinks({ profileId, onConflict }: { profileId: number; onConflict: (unsaved: unknown) => void }) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [items, setItems] = useState<{ id: number; label: string; url: string; status: string; revision: number }[]>([]);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const load = useCallback(async () => {
    const data = await studioRequest<{ results: typeof items }>(`/api/studio/social-links?profile=${profileId}`);
    setItems(data.results);
  }, [profileId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  const actions = useBusyAction();
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await actions.run("add", async () => {
      try {
        await studioRequest("/api/studio/social-links", "POST", { profile: profileId, label, url, slug: label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""), position: items.length, status: "published", publish_at: null });
        setLabel(""); setUrl(""); setError(""); setAdding(false);
        toast("Social link added.");
        await load();
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) onConflict({ label, url });
        else setError("Unable to add this link. Check the label and the address (https only).");
      }
    });
  }
  async function remove(item: (typeof items)[number]) {
    if (!(await confirm({ title: `Remove “${item.label}”?`, description: "This link is removed from your site and footer.", confirmLabel: "Remove link", destructive: true }))) return;
    await actions.run(`remove-${item.id}`, async () => {
      try {
        await studioRequest(`/api/studio/social-links/${item.id}`, "DELETE", { expected_revision: item.revision, permanent: true, confirm: true });
        toast("Social link removed.");
        await load();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to remove this link."); }
    });
  }
  return <section id="social" aria-labelledby="social-heading" className="scroll-mt-24 grid gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="social-heading" className="text-2xl font-semibold">Social links</h2>
      <button type="button" className="ds-button ds-button-secondary" onClick={() => setAdding(true)}>Add link</button>
    </div>
    <ul className="grid gap-2">{items.map((item) => <li key={item.id} className="ds-card flex flex-wrap items-center justify-between gap-3">
      <span>{item.label} <span className="ds-muted text-sm break-all">{item.url}</span></span>
      <BusyButton className="ds-link text-sm text-red-700" busy={actions.pending === `remove-${item.id}`} busyText="Removing…" disabled={actions.busy} onClick={() => void remove(item)}>Remove<span className="sr-only"> {item.label}</span></BusyButton>
    </li>)}</ul>
    <FormDialog open={adding} title="Add a social link" onRequestClose={() => setAdding(false)}>
      <form onSubmit={add} className="flex flex-col gap-4" aria-label="Add a social link">
        <TextField label="Label" required maxLength={80} value={label} onChange={(event) => setLabel(event.target.value)} />
        <TextField label="Address (https)" type="url" required value={url} onChange={(event) => setUrl(event.target.value)} error={error || undefined} />
        <div className="studio-dialog-actions">
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setAdding(false)}>Cancel</button>
          <BusyButton type="submit" className="ds-button ds-button-primary" busy={actions.pending === "add"} busyText="Adding…">Add link</BusyButton>
        </div>
      </form>
    </FormDialog>
  </section>;
}
