import Image from "next/image";
import type React from "react";
import { ArrowUpRight, Award, FileText } from "lucide-react";
import { Badge, Button, Card, type Tone } from "@/components/ui";
import { safeExternalUrl, safeMediaUrl } from "@/lib/career";
import { getProfessional, type ProfessionalItem } from "@/lib/public-professional";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicUnavailable } from "@/components/public/public-states";
import { ConsentVideo } from "./consent-video";
import { getSiteCopy } from "@/lib/public-site";

const STAGE_LABEL: Record<string, string> = { active: "Active", experiment: "Experiment", future: "Future" };
const STAGE_TONE: Record<string, Tone> = { active: "success", experiment: "warning", future: "neutral" };

function dateRange(start: string | null, end: string | null) {
  if (!start) return null;
  return <><time dateTime={start}>{start}</time>{end && <> – <time dateTime={end}>{end}</time></>}</>;
}

/** One initiative, programme, resource, talk or appearance as a card (phase R7). */
function ItemCard({ item, stage }: { item: ProfessionalItem; stage?: boolean }) {
  const image = safeMediaUrl(item.image?.url);
  const link = safeExternalUrl(item.public_url);
  const attachment = safeMediaUrl(item.attachment_url);
  const facts: ({ label: string; value: React.ReactNode } | null)[] = [
    item.launch_date ? { label: "Launched", value: <time dateTime={item.launch_date}>{item.launch_date}</time> } : null,
    item.start_date ? { label: "When", value: dateRange(item.start_date, item.end_date) } : null,
    item.duration_weeks ? { label: "Duration", value: `${item.duration_weeks} weeks` } : null,
    item.location ? { label: "Where", value: item.location } : null,
    item.outlet ? { label: "Outlet", value: item.outlet } : null,
  ];
  const shown = facts.filter((fact): fact is { label: string; value: React.ReactNode } => fact !== null);
  return <Card as="article" padding="none" className="impact-card">
    {image && item.image && <div className="impact-card-media"><Image src={image} alt={item.image.alt} width={Math.min(item.image.width, 1200)}
      height={Math.min(item.image.height, 800)} sizes="(min-width: 1024px) 40vw, 100vw" /></div>}
    <div className="ui-card-body">
      {stage && item.stage && <Badge tone={STAGE_TONE[item.stage] ?? "neutral"} data-stage={item.stage}>{STAGE_LABEL[item.stage] ?? item.stage}</Badge>}
      <h3 className="ui-card-title impact-card-title">{item.title}</h3>
      {item.description && <p className="impact-description">{item.description}</p>}
      {item.metric && <p className="impact-metric"><span className="impact-metric-value">{item.metric.value}</span> <span className="impact-metric-label">{item.metric.label}</span></p>}
      {shown.length > 0 && <dl className="impact-facts">{shown.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>}
      {!!item.areas?.length && <ul className="r7-chips" aria-label="Areas">{item.areas.map((area, index) => <li key={index}>{area}</li>)}</ul>}
      {!!item.certificates?.length && <ul className="r7-chips" aria-label="Certificates">{item.certificates.map((value, index) => <li key={index} data-used=""><Award aria-hidden="true" size={14} />{value}</li>)}</ul>}
      {item.video_id && <ConsentVideo id={item.video_id} />}
      {(link || attachment) && <div className="impact-actions">
        {link && <Button asChild variant="outline" size="sm"><a href={link} target="_blank" rel="noopener noreferrer">Visit<ArrowUpRight aria-hidden="true" size={16} /><span className="sr-only"> {item.title} (opens in a new tab)</span></a></Button>}
        {attachment && <a className="ds-link impact-attachment" href={attachment} target="_blank" rel="noopener noreferrer"><FileText aria-hidden="true" size={16} />View attachment<span className="sr-only"> for {item.title} (opens in a new tab)</span></a>}
      </div>}
    </div>
  </Card>;
}

/** A group with nothing published is not rendered at all (R0): visitors never see an empty heading. */
function Group({ id, title, items, stage = false }: { id: string; title: string; items: ProfessionalItem[]; stage?: boolean }) {
  if (items.length === 0) return null;
  return <section id={id} aria-labelledby={`${id}-heading`} className="r7-section">
    <h2 id={`${id}-heading`} className="r7-section-title">{title}</h2>
    <div className="impact-grid">{items.map((item) => <ItemCard key={item.slug} item={item} stage={stage} />)}</div>
  </section>;
}

/** /initiatives (phase R7 look): initiatives (with stage), teaching (programmes and resources), speaking and media. */
export async function InitiativesPage() {
  const kinds = ["initiatives", "programmes", "teaching", "speaking", "media"] as const;
  const results = await Promise.all(kinds.map((kind) => readPublicOrUnavailable(getProfessional(kind))));
  if (results.some((result) => !result.ok && "unavailable" in result)) return <PublicUnavailable />;
  const [initiatives, programmes, teaching, speaking, media] = results.map((result) => (result.ok ? result.data : []));
  const groups = [
    { id: "initiatives", title: "Initiatives", items: initiatives, stage: true },
    { id: "teaching", title: "Teaching", items: [...programmes, ...teaching], stage: false },
    { id: "speaking", title: "Speaking", items: speaking, stage: false },
    { id: "media", title: "Media appearances", items: media, stage: false },
  ].filter((group) => group.items.length > 0);
  const counts = groups.map((group) => ({ value: group.items.length, label: group.id === "media" ? "media" : group.title.toLowerCase() }));
  return <main id="main-content" tabIndex={-1} className="flex-1">
    <header className="r7-hero">
      <div className="ui-container r7-hero-inner">
        <h1 className="r7-title">{(await getSiteCopy())("initiatives.title")}</h1>
        {counts.length > 1 && <dl className="work-stats">{counts.map((item) => <div key={item.label}><dt className="sr-only">{item.label}</dt>
          <dd><span className="work-stat-value">{item.value}</span> <span aria-hidden="true">{item.label}</span></dd></div>)}</dl>}
      </div>
    </header>
    {groups.length > 1 && <nav aria-label="Initiatives contents" className="r7-contents">
      <ul className="ui-container">{groups.map((group) => <li key={group.id}><a href={`#${group.id}`}>{group.id === "media" ? "Media" : group.title}</a></li>)}</ul>
    </nav>}
    <div className="ui-container r7-sheet">
      {groups.length === 0 && <p className="ds-muted mt-6">No public content is available yet.</p>}
      {groups.map((group) => <Group key={group.id} {...group} />)}
    </div>
  </main>;
}
