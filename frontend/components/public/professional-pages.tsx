import Image from "next/image";
import { safeExternalUrl, safeMediaUrl } from "@/lib/career";
import { getProfessional, type ProfessionalItem } from "@/lib/public-professional";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicUnavailable } from "@/components/public/public-states";
import { ConsentVideo } from "./consent-video";

function Card({ item }: { item: ProfessionalItem }) {
  const image = safeMediaUrl(item.image?.url);
  const link = safeExternalUrl(item.public_url);
  const attachment = safeMediaUrl(item.attachment_url);
  return <article className="ds-card professional-card">
    {image && item.image && <Image src={image} alt={item.image.alt} width={item.image.width} height={item.image.height} sizes="(min-width: 800px) 40vw, 90vw" />}
    <h2 className="text-xl font-semibold">{item.title}</h2>
    {item.description && <p className="professional-description">{item.description}</p>}
    {item.launch_date && <p>Platform launch: <time dateTime={item.launch_date}>{item.launch_date}</time></p>}
    {item.start_date && <p>Event or cohort: <time dateTime={item.start_date}>{item.start_date}</time>{item.end_date && <> – <time dateTime={item.end_date}>{item.end_date}</time></>}</p>}
    {item.location && <p>{item.location}</p>}{item.outlet && <p>{item.outlet}</p>}
    {item.duration_weeks && <p>{item.duration_weeks} weeks</p>}
    {!!item.areas?.length && <section><h3 className="font-semibold">Areas</h3><ul>{item.areas.map((area, i) => <li key={i}>{area}</li>)}</ul></section>}
    {!!item.certificates?.length && <section><h3 className="font-semibold">Certificates</h3><ul>{item.certificates.map((value, i) => <li key={i}>{value}</li>)}</ul></section>}
    {item.metric && <p>{item.metric.label}: {item.metric.value}</p>}
    {link && <a className="ds-link" href={link} target="_blank" rel="noopener noreferrer">Visit public link</a>}
    {attachment && <a className="ds-link" href={attachment} target="_blank" rel="noopener noreferrer">View attachment</a>}
    {item.video_id && <ConsentVideo id={item.video_id} />}
  </article>;
}

export async function ProfessionalPage({ section }: { section: "initiatives" | "teaching" | "speaking" | "media" }) {
  const kinds = section === "initiatives" ? ["initiatives", "programmes"] as const :
    section === "teaching" ? ["programmes", "teaching"] as const : [section] as const;
  // Backend trouble on any list throws (error page). A list the backend does not have counts as empty.
  const results = await Promise.all(kinds.map((kind) => readPublicOrUnavailable(getProfessional(kind))));
  if (results.some((result) => !result.ok && "unavailable" in result)) return <PublicUnavailable />;
  const data: ProfessionalItem[][] = results.map((result) => (result.ok ? result.data : []));
  const titles = { initiatives: "Initiatives", teaching: "Teaching", speaking: "Speaking", media: "Media appearances" };
  return <main id="main-content" tabIndex={-1} className="ds-container py-16 sm:py-24">
    <h1 className="text-4xl font-semibold">{titles[section]}</h1>
    {data.every((items) => !items.length) && <p className="ds-muted mt-6">No public content is available yet.</p>}
    {data.map((items, index) => items.length > 0 && <section key={kinds[index]} className="mt-10">
      <h2 className="text-2xl font-semibold">{kinds[index] === "programmes" ? "Programmes" : titles[section]}</h2>
      <div className="professional-grid">{items.map((item) => <Card key={item.slug} item={item} />)}</div>
    </section>)}
  </main>;
}
