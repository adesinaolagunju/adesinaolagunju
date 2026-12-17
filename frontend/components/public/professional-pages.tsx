import Image from "next/image";
import { safeExternalUrl, safeMediaUrl } from "@/lib/career";
import { getProfessional, type ProfessionalItem } from "@/lib/public-professional";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicUnavailable } from "@/components/public/public-states";
import { ConsentVideo } from "./consent-video";
import { getSiteCopy } from "@/lib/public-site";

const STAGE_LABEL: Record<string, string> = { active: "Active", experiment: "Experiment", future: "Future" };

function Card({ item, stage }: { item: ProfessionalItem; stage?: boolean }) {
  const image = safeMediaUrl(item.image?.url);
  const link = safeExternalUrl(item.public_url);
  const attachment = safeMediaUrl(item.attachment_url);
  return <article className="ds-card professional-card">
    {stage && item.stage && <span className="career-badge" data-stage={item.stage}>{STAGE_LABEL[item.stage] ?? item.stage}</span>}
    {image && item.image && <Image src={image} alt={item.image.alt} width={item.image.width} height={item.image.height} sizes="(min-width: 800px) 40vw, 90vw" />}
    <h3 className="text-xl font-semibold">{item.title}</h3>
    {item.description && <p className="professional-description">{item.description}</p>}
    {item.launch_date && <p>Platform launch: <time dateTime={item.launch_date}>{item.launch_date}</time></p>}
    {item.start_date && <p>Event or cohort: <time dateTime={item.start_date}>{item.start_date}</time>{item.end_date && <> – <time dateTime={item.end_date}>{item.end_date}</time></>}</p>}
    {item.location && <p>{item.location}</p>}{item.outlet && <p>{item.outlet}</p>}
    {item.duration_weeks && <p>{item.duration_weeks} weeks</p>}
    {!!item.areas?.length && <section><h4 className="font-semibold">Areas</h4><ul>{item.areas.map((area, i) => <li key={i}>{area}</li>)}</ul></section>}
    {!!item.certificates?.length && <section><h4 className="font-semibold">Certificates</h4><ul>{item.certificates.map((value, i) => <li key={i}>{value}</li>)}</ul></section>}
    {item.metric && <p>{item.metric.label}: {item.metric.value}</p>}
    {link && <a className="ds-link" href={link} target="_blank" rel="noopener noreferrer">Visit public link</a>}
    {attachment && <a className="ds-link" href={attachment} target="_blank" rel="noopener noreferrer">View attachment</a>}
    {item.video_id && <ConsentVideo id={item.video_id} />}
  </article>;
}

/** A group with nothing published is not rendered at all (R0): visitors never see an empty heading. */
function Section({ id, title, items, stage = false }: { id: string; title: string; items: ProfessionalItem[]; stage?: boolean }) {
  if (items.length === 0) return null;
  return <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-28 mt-14">
    <h2 id={`${id}-heading`} className="text-3xl font-semibold">{title}</h2>
    <div className="professional-grid mt-6">{items.map((item) => <Card key={item.slug} item={item} stage={stage} />)}</div>
  </section>;
}

/** /initiatives: initiatives (with stage), teaching (programmes and teaching resources), speaking and media. */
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
  return <main id="main-content" tabIndex={-1} className="ds-container py-16 sm:py-24">
    <h1 className="text-4xl font-semibold">{(await getSiteCopy())("initiatives.title")}</h1>
    {groups.length > 1 && <nav aria-label="Initiatives contents" className="mt-4 flex flex-wrap gap-4 text-sm">
      {groups.map((group) => <a key={group.id} className="ds-link" href={`#${group.id}`}>{group.id === "media" ? "Media" : group.title}</a>)}
    </nav>}
    {groups.length === 0 && <p className="ds-muted mt-6">No public content is available yet.</p>}
    {groups.map((group) => <Section key={group.id} {...group} />)}
  </main>;
}
