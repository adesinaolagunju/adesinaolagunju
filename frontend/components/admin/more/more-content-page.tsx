"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmProvider } from "@/components/admin/ui/confirm";
import { SingleProfile } from "@/components/admin/single-profile";
import { FeatureOffNotice, useFeature, type FeatureKey } from "@/components/admin/site/features-page";
import { SimpleListEditor, type ListSpec } from "@/components/admin/more/simple-list-editor";
import { studioRequest } from "@/lib/studio-client";
import { DEFAULT_STEPS } from "@/lib/extras";

/** Phase R10 part 2: Studio ▸ Content ▸ More content. Short ordered lists, one tab each (?tab=stats|steps|faq|awards|languages). */
type Tab = "stats" | "steps" | "faq" | "awards" | "languages";
/** One tab of a tabbed-lists screen. `feature`: a notice shows while that switch is off. */
export type TabSpec = { label: string; intro: string; feature?: FeatureKey; featureName?: string; spec: ListSpec };
export const s = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));

const SPECS: Record<Tab, TabSpec> = {
  stats: {
    label: "Stats", intro: "A band of numbers on your home page, such as “120+ students taught”. Use only numbers you can back up.",
    spec: { resource: "editorial-stats", noun: "stat", empty: "No stats yet. Three or four strong numbers work best.",
      summary: (item) => `${s(item.value)}${s(item.suffix)} ${s(item.label)}`, detail: (item) => s(item.source_note) ? `Source (private): ${s(item.source_note)}` : "",
      fields: [
        { key: "value", label: "Number", kind: "text", required: true, max: 12, placeholder: "120" },
        { key: "suffix", label: "After the number (optional)", kind: "text", max: 4, placeholder: "+", hint: "For example +, % or k." },
        { key: "label", label: "What it counts", kind: "text", required: true, max: 60, placeholder: "students taught" },
        { key: "source_note", label: "Source (private, optional)", kind: "text", max: 200, hint: "Only you see this: where the number comes from." },
      ] },
  },
  steps: {
    label: "How I work", intro: "The steps shown under “How I work” on your Services page.",
    spec: { resource: "editorial-process-steps", noun: "step", empty: `No steps yet, so Services shows the default steps: ${DEFAULT_STEPS.map((step) => step.title).join(", ")}.`,
      summary: (item) => s(item.title), detail: (item) => s(item.description),
      fields: [
        { key: "title", label: "Step", kind: "text", required: true, max: 80, placeholder: "Scoping call" },
        { key: "description", label: "Description (optional)", kind: "textarea", max: 300, placeholder: "We agree goals, budget and timeline." },
      ] },
  },
  faq: {
    label: "FAQ", intro: "Questions visitors often ask, with your answers. Leave a blank line between paragraphs.", feature: "faq",
    spec: { resource: "editorial-faqs", noun: "question", empty: "No questions yet.", summary: (item) => s(item.question),
      detail: (item) => ({ general: "Services and Contact", services: "Services page", contact: "Contact page" } as Record<string, string>)[s(item.scope)] ?? "",
      fields: [
        { key: "question", label: "Question", kind: "text", required: true, max: 200, placeholder: "Do you work with clients outside Nigeria?" },
        { key: "answer", label: "Answer", kind: "textarea", required: true, max: 3000 },
        { key: "scope", label: "Which page", kind: "select", options: [{ value: "general", label: "Services and Contact" },
          { value: "services", label: "Services page" }, { value: "contact", label: "Contact page" }] },
      ] },
  },
  awards: {
    label: "Awards", intro: "Awards and honours, shown on your Experience page.", feature: "awards",
    spec: { resource: "editorial-awards", noun: "award", empty: "No awards yet.", summary: (item) => s(item.title),
      detail: (item) => [s(item.issuer), s(item.year)].filter(Boolean).join(", "),
      fields: [
        { key: "title", label: "Award", kind: "text", required: true, max: 160 },
        { key: "issuer", label: "Given by (optional)", kind: "text", max: 160 },
        { key: "year", label: "Year (optional)", kind: "year" },
        { key: "description", label: "Description (optional)", kind: "textarea", max: 500 },
        { key: "url", label: "Link (optional)", kind: "url", max: 500, placeholder: "https://…", hint: "A page about the award." },
      ] },
  },
  languages: {
    label: "Languages", intro: "The languages you speak, shown on your Experience page.", feature: "languages",
    spec: { resource: "editorial-languages", noun: "language", empty: "No languages yet.", summary: (item) => s(item.name),
      detail: (item) => ({ native: "Native", fluent: "Fluent", professional: "Professional working", conversational: "Conversational", basic: "Basic" } as Record<string, string>)[s(item.proficiency)] ?? "",
      fields: [
        { key: "name", label: "Language", kind: "text", required: true, max: 60, placeholder: "Yoruba" },
        { key: "proficiency", label: "Level", kind: "select", options: [{ value: "native", label: "Native" }, { value: "fluent", label: "Fluent" },
          { value: "professional", label: "Professional working" }, { value: "conversational", label: "Conversational" }, { value: "basic", label: "Basic" }] },
      ] },
  },
};
export function MoreContentPage() {
  return <TabbedListsPage title="More content" intro="Short lists that add detail to your pages. Use the arrows to change the order." tabs={SPECS}
    special={(tab, profile) => tab === "stats" ? <StatsBlockNotice profile={profile} /> : null} />;
}

/** A Studio screen of ordered lists, one tab each (?tab=<key>; the first tab by default). */
export function TabbedListsPage({ title, intro, tabs, special, footer }: {
  title: string; intro: string; tabs: Record<string, TabSpec>;
  /** An extra notice for a tab without a feature switch. */
  special?: (tab: string, profile: number) => React.ReactNode;
  footer?: React.ReactNode;
}) {
  return <ConfirmProvider><SingleProfile>{(id) => <TabbedLists profile={Number(id)} title={title} intro={intro} tabs={tabs} special={special}
    footer={footer} />}</SingleProfile></ConfirmProvider>;
}

function TabbedLists({ profile, title, intro, tabs, special, footer }: { profile: number; title: string; intro: string; tabs: Record<string, TabSpec>;
  special?: (tab: string, profile: number) => React.ReactNode; footer?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const keys = Object.keys(tabs);
  const param = searchParams.get("tab");
  const tab = param && keys.includes(param) ? param : keys[0];
  const current = tabs[tab];
  return <div className="grid gap-8">
    <header>
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="ds-muted">{intro}</p>
    </header>
    <div className="ds-tabs" role="tablist" aria-label="Content type">
      {keys.map((key) => <button key={key} type="button" role="tab" id={`more-tab-${key}`} aria-selected={tab === key} aria-controls="more-panel"
        className="ds-tab" onClick={() => router.replace(`${pathname}?tab=${key}`, { scroll: false })}>{tabs[key].label}</button>)}
    </div>
    <section role="tabpanel" id="more-panel" aria-labelledby={`more-tab-${tab}`} className="grid gap-4">
      <p className="ds-muted">{current.intro}</p>
      <SimpleListEditor key={tab} spec={current.spec} profile={profile}
        notice={current.feature ? <FeatureNotice profile={profile} feature={current.feature} name={current.featureName ?? current.label} /> : special?.(tab, profile) ?? null} />
    </section>
    {footer}
  </div>;
}

function FeatureNotice({ profile, feature, name }: { profile: number; feature: FeatureKey; name: string }) {
  const enabled = useFeature(profile, feature);
  return enabled === false ? <FeatureOffNotice name={name} /> : null;
}

/** The stats band has no switch of its own: it shows when its home page block is on. */
function StatsBlockNotice({ profile }: { profile: number }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    studioRequest<{ sections: { kind: string; enabled: boolean }[] }>(`/api/studio/home-layout?profile=${profile}`)
      .then((data) => { if (active) setOn(data.sections.some((item) => item.kind === "stats" && item.enabled)); })
      .catch(() => { if (active) setOn(null); });
    return () => { active = false; };
  }, [profile]);
  return on === false ? <p className="studio-note" role="status">The Stats band is off on your home page, so these numbers are not shown yet.
    {" "}<Link className="ds-link" href="/admin/home-page">Turn it on in Home page</Link>.</p> : null;
}
