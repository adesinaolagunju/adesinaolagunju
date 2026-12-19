"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Quote } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { EditorShell } from "@/components/admin/ui/editor-shell";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { ImageField } from "@/components/admin/ui/image-field";
import { Select, TextArea, TextField, Toggle } from "@/components/admin/ui/fields";
import { ListView, StudioPageHeader, type ListFilter, type ListItem } from "@/components/admin/ui/list-view";
import { safeImageUrl } from "@/components/admin/media-library";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { SlugField } from "@/components/admin/ui/slug";
import { useStudioToast } from "@/components/admin/studio-shell";
import { FeatureOffNotice, useFeature } from "@/components/admin/site/features-page";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import type { MediaAsset } from "@/components/admin/media-library";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";
import { RELATIONSHIPS } from "@/lib/testimonials";

/** Phase R10: Testimonials. A ListView and an editor, opened with ?testimonial=<id> or ?testimonial=new. */
type Row = { id: number; revision: number; slug: string; quote: string; author_name: string; author_role: string; author_company: string;
  author_url: string; photo: number | null; relationship: string; project: number | null; service: number | null; year: number | null;
  featured: boolean; permission_confirmed: boolean; position: number; status: string; publish_at: string | null; updated_at?: string };
type Choice = { id: number; title: string };
type Loaded = { profile: number; rows: Row[]; projects: Choice[]; services: Choice[]; media: Map<number, MediaAsset> };
type Form = Omit<Row, "id" | "revision" | "publish_at" | "updated_at" | "year"> & { year: string; publish_local: string };

const byTitle = (a: Choice, b: Choice) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" });

function emptyForm(): Form {
  return { slug: "", quote: "", author_name: "", author_role: "", author_company: "", author_url: "", photo: null, relationship: "client",
    project: null, service: null, year: "", featured: false, permission_confirmed: false, position: 0, status: "draft", publish_local: "" };
}
function asForm(row: Row): Form {
  const { id: _id, revision: _revision, publish_at, updated_at: _updated, year, ...rest } = row;
  void _id; void _revision; void _updated;
  return { ...rest, year: year ? String(year) : "", publish_local: toLocalDateTime(publish_at) };
}

async function fetchTestimonials(): Promise<Loaded> {
  const [people, data, services, media] = await Promise.all([
    studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
    studioRequest<{ results: Row[] }>("/api/studio/editorial-testimonials"),
    studioRequest<{ results: { id: number; name: string }[] }>("/api/studio/editorial-services"),
    loadMediaIndex().catch(() => new Map<number, MediaAsset>()),
  ]);
  const profile = people.results[0]?.id ?? 0;
  const projects = await studioRequest<{ results: Choice[] }>(`/api/studio/portfolio-projects?profile=${profile}`);
  return { profile, rows: data.results, media, projects: [...projects.results].sort(byTitle),
    services: services.results.map((item) => ({ id: item.id, title: item.name })).sort(byTitle) };
}

export function TestimonialsEditor() {
  return <ConfirmProvider><TestimonialsBody /></ConfirmProvider>;
}

function TestimonialsBody() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const param = searchParams.get("testimonial");
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const enabled = useFeature(data?.profile ?? null, "testimonials");

  async function load() {
    try { setData(await fetchTestimonials()); setError(""); }
    catch { setError("Unable to load testimonials. Check your connection and retry."); }
  }
  useEffect(() => {
    let active = true;
    fetchTestimonials()
      .then((loaded) => { if (active) { setData(loaded); setError(""); } })
      .catch(() => { if (active) setError("Unable to load testimonials. Check your connection and retry."); });
    return () => { active = false; };
  }, []);

  function openEditor(id: number | "new" | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (id === null) params.delete("testimonial"); else params.set("testimonial", String(id));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }
  async function bulk(ids: number[], change: "publish" | "unpublish" | "delete") {
    const label = change === "publish" ? "Publish" : change === "unpublish" ? "Unpublish" : "Delete";
    if (!await confirm({ title: `${label} ${ids.length} testimonial${ids.length === 1 ? "" : "s"}?`, description: change === "delete" ? "This cannot be undone." : undefined,
      confirmLabel: label, destructive: change !== "publish" })) return;
    let failure = "";
    try {
      for (const id of ids) {
        const row = data?.rows.find((item) => item.id === id);
        if (!row) continue;
        if (change === "delete") await studioRequest(`/api/studio/editorial-testimonials/${id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        else await studioRequest(`/api/studio/editorial-testimonials/${id}`, "PATCH", { expected_revision: row.revision, status: change === "publish" ? "published" : "draft" });
      }
      toast(`${label} done.`);
    } catch (reason) {
      failure = reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields)
        : reason instanceof Error ? reason.message : "Some items could not be changed.";
    }
    await load();
    if (failure) setError(failure);
  }

  if (error && !data) return <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>;
  if (!data) return <p role="status">Loading testimonials…</p>;
  const items: ListItem[] = data.rows.map((row) => {
    const photo = row.photo ? data.media.get(row.photo) : undefined;
    const url = photo && photo.visibility === "public" ? safeImageUrl(photo.url) : null;
    return { id: row.id, title: `${row.author_name}: “${row.quote.slice(0, 60)}${row.quote.length > 60 ? "…" : ""}”`,
      status: row.status, publishAt: row.publish_at, updated: row.updated_at ?? "", featured: row.featured,
      meta: [row.author_role, row.author_company].filter(Boolean).join(", "), thumbnail: url ? { url, alt: photo?.alt ?? "" } : null };
  });
  const featuredFilter: ListFilter<ListItem>[] = [{ id: "featured", label: "Featured", options: [{ value: "yes", label: "Featured" }, { value: "no", label: "Not featured" }],
    values: (item) => [item.featured ? "yes" : "no"] }];
  const editing = param !== null;
  const selected = param && param !== "new" ? data.rows.find((row) => String(row.id) === param) ?? null : null;
  const missing = editing && param !== "new" && !selected;

  return <div className="grid gap-7">
    <StudioPageHeader title="Testimonials" description={<>Quotes from clients, colleagues and students. Publish only with the person&apos;s permission.
      They show on the home page (add the block in Home page), under the service and on the case study they are about.</>}
      actions={<button type="button" className="ds-button ds-button-primary inline-flex items-center gap-2" onClick={() => openEditor("new")}><Plus size={16} aria-hidden="true" />New testimonial</button>} />
    {enabled === false && <FeatureOffNotice name="Testimonials" />}
    {error && <div role="alert" className="ds-card">{error}</div>}
    <ListView label="Testimonials" storageKey="testimonials" items={items} filters={featuredFilter} rowHref={(item) => `${pathname}?testimonial=${item.id}`}
      bulkActions={[{ label: "Publish", run: (ids) => bulk(ids, "publish") }, { label: "Unpublish", run: (ids) => bulk(ids, "unpublish") },
        { label: "Delete", destructive: true, run: (ids) => bulk(ids, "delete") }]}
      empty={{ title: "Add your first testimonial", body: "A short quote from someone you worked with builds trust with new visitors.",
        where: "Testimonials appear on your home page (with the Testimonials block), on services and on case studies.", icon: <Quote size={28} />,
        actionLabel: "Add your first testimonial", actionHref: `${pathname}?testimonial=new` }} />
    {missing && <p role="alert" className="ds-card">That testimonial no longer exists. <button type="button" className="ds-link" onClick={() => openEditor(null)}>Back to the list</button></p>}
    {editing && !missing && <TestimonialForm key={param} row={selected} data={data} confirm={confirm}
      onSaved={async (text) => { toast(text); await load(); openEditor(null); }} onClose={() => openEditor(null)} onReload={load} />}
  </div>;
}

function TestimonialForm({ row, data, confirm, onSaved, onClose, onReload }: {
  row: Row | null; data: Loaded; confirm: ReturnType<typeof useConfirm>;
  onSaved: (message: string) => Promise<void>; onClose: () => void; onReload: () => Promise<void>;
}) {
  const [form, setForm] = useState<Form>(() => (row ? asForm(row) : emptyForm()));
  const [initial] = useState<Form>(() => (row ? asForm(row) : emptyForm()));
  const [manualSlug, setManualSlug] = useState(Boolean(row));
  const [media, setMedia] = useState(data.media);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));
  const err = (key: string) => errors[key]?.[0];
  const idOrNull = (value: string) => (value ? Number(value) : null);

  async function save(mode: "draft" | "publish" | "unpublish" | "keep", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const status = mode === "publish" ? "published" : mode === "unpublish" || (mode === "draft" && !row) ? "draft" : form.status || "draft";
    if (status === "published" && !form.permission_confirmed) {
      setErrors({ permission_confirmed: ["Confirm you have permission to publish this testimonial."] });
      setError("Confirm you have the person's permission before publishing.");
      return;
    }
    setSaving(true); setError(""); setErrors({});
    const year = form.year.trim();
    const payload: Record<string, unknown> = {
      profile: data.profile, slug: form.slug, quote: form.quote.trim(), author_name: form.author_name.trim(), author_role: form.author_role.trim(),
      author_company: form.author_company.trim(), author_url: form.author_url.trim(), photo: form.photo, relationship: form.relationship,
      project: form.project, service: form.service, year: /^\d{4}$/.test(year) ? Number(year) : null, featured: form.featured,
      permission_confirmed: form.permission_confirmed, position: Number(form.position) || 0, status,
      publish_at: toUtcDateTime(form.publish_local, row?.publish_at ?? null),
    };
    if (year && !/^\d{4}$/.test(year)) { setSaving(false); setErrors({ year: ["Enter a year such as 2025."] }); setError("Enter the year as four digits."); return; }
    if (row) payload.expected_revision = row.revision;
    try {
      if (row) await studioRequest<Row>(`/api/studio/editorial-testimonials/${row.id}`, "PATCH", payload);
      else await studioRequest<Row>("/api/studio/editorial-testimonials", "POST", payload);
      await onSaved(mode === "publish" ? "Testimonial published." : mode === "unpublish" ? "Testimonial unpublished." : "Testimonial saved.");
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError(describeFieldErrors(reason.fields)); }
      else setError(reason instanceof Error ? reason.message : "Unable to save this testimonial.");
    } finally { setSaving(false); }
  }
  async function close() {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    onClose();
  }
  const title = row ? `Testimonial from ${row.author_name}` : "New testimonial";

  return <FormDialog wide open error={error} title={title} onRequestClose={() => void close()}>
  <section aria-label="Testimonial editor">
    <EditorShell title={title} status={form.status || "draft"} publishAt={row?.publish_at ?? null} dirty={dirty} busy={saving}
      actions={{ saveDraft: () => void save("draft"), publish: () => void save("publish"), unpublish: () => void save("unpublish"), viewOnSite: "/" }}>
      <form onSubmit={(event) => void save("keep", event)} className="grid gap-5" noValidate>
        <TextArea label="Quote" required maxLength={1200} rows={5} hint="Their words, lightly edited at most. Two to four sentences read best."
          value={form.quote} error={err("quote")} onChange={(event) => set("quote", event.target.value)} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Name" required maxLength={120} value={form.author_name} error={err("author_name")}
            onChange={(event) => set("author_name", event.target.value)} />
          <Select label="Relationship" value={form.relationship} error={err("relationship")} onChange={(event) => set("relationship", event.target.value)}>
            {Object.entries(RELATIONSHIPS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <TextField label="Role (optional)" placeholder="CTO" maxLength={120} value={form.author_role} error={err("author_role")}
            onChange={(event) => set("author_role", event.target.value)} />
          <TextField label="Company or school (optional)" maxLength={120} value={form.author_company} error={err("author_company")}
            onChange={(event) => set("author_company", event.target.value)} />
        </div>
        <ImageField id="testimonial-photo" label="Photo (optional)" hint="A small, public photo of the person. Initials are shown otherwise."
          value={form.photo ? media.get(form.photo) ?? null : null} error={err("photo")}
          onChange={(asset) => { if (asset) setMedia((current) => new Map(current).set(asset.id, asset)); set("photo", asset?.id ?? null); }} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="About a case study (optional)" hint="Also shown on that case study." value={form.project ? String(form.project) : ""}
            error={err("project")} onChange={(event) => set("project", idOrNull(event.target.value))}>
            <option value="">None</option>
            {data.projects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </Select>
          <Select label="About a service (optional)" hint="Also shown under that service." value={form.service ? String(form.service) : ""}
            error={err("service")} onChange={(event) => set("service", idOrNull(event.target.value))}>
            <option value="">None</option>
            {data.services.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </Select>
        </div>
        <Toggle id="testimonial-featured" label="Featured" hint="Featured testimonials come first." checked={form.featured} onChange={(value) => set("featured", value)} />
        <div className="grid gap-1">
          <Toggle id="testimonial-permission" label="I have their permission to publish this" hint="Required before publishing. Keep their written agreement (an email is enough)."
            checked={form.permission_confirmed} onChange={(value) => set("permission_confirmed", value)} />
          {err("permission_confirmed") && <p role="alert" className="text-sm text-danger">{err("permission_confirmed")}</p>}
        </div>
        <MoreOptions label="More options">
          {/* Internal only (never in an address); the start of the quote keeps two quotes from one person apart. */}
          <SlugField title={`${form.author_name} ${form.quote.split(/\s+/).slice(0, 4).join(" ")}`} value={form.slug} manual={manualSlug} error={err("slug")}
            onChange={(value, manual) => { set("slug", value); setManualSlug(manual); }} />
          <TextField label="Profile link (optional)" type="url" placeholder="https://www.linkedin.com/in/…" maxLength={500} value={form.author_url}
            error={err("author_url")} onChange={(event) => set("author_url", event.target.value)} />
          <TextField label="Year (optional)" inputMode="numeric" maxLength={4} value={form.year} error={err("year")} onChange={(event) => set("year", event.target.value)} />
          <TextField label="Order" type="number" min={0} hint="Lower numbers come first (after featured ones)." value={String(form.position)}
            error={err("position")} onChange={(event) => set("position", Math.max(0, Number(event.target.value) || 0))} />
          <TextField label="Publish at (optional)" type="datetime-local" value={form.publish_local} onChange={(event) => set("publish_local", event.target.value)} />
        </MoreOptions>
      </form>
    </EditorShell>
    <ConflictDialog open={conflict} unsaved={form} onReload={() => { setConflict(false); void onReload(); }} onClose={() => setConflict(false)} />
  </section>
  </FormDialog>;
}
