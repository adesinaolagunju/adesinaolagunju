import Image from "next/image";
import { AboutContents } from "@/components/public/about-contents";
import { JsonLd } from "@/components/public/json-ld";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { safeMediaUrl } from "@/lib/career";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { getPublicIdentity, type IdentitySection } from "@/lib/public-identity";
import { getEditorial } from "@/lib/public-editorial";
import { getStructuredIdentity, structuredOrigin } from "@/lib/seo";
import { personNode, profilePageNode } from "@/lib/structured-data";
import { getArticleIndex } from "@/lib/public-articles";
import { readDiscovery } from "@/lib/discovery";
import { getSiteCopy } from "@/lib/public-site";

/** Labels for the philosophy kinds (plain words, no uppercase styling). */
const KIND_LABEL: Record<string, string> = { mission: "Mission", vision: "Vision", philosophy: "Philosophy", value: "Value", values: "Values" };

const DATE_FORMAT = (item: IdentitySection): string | null => {
  if (!item.date_precision || item.year === null) return null;
  const year = String(item.year).padStart(4, "0");
  if (item.date_precision === "year") return year;
  if (item.month === null) return null;
  const month = String(item.month).padStart(2, "0");
  if (item.date_precision === "month") return `${year}-${month}`;
  return item.day === null ? null : `${year}-${month}-${String(item.day).padStart(2, "0")}`;
};

/** Contents list entries are rendered only for sections that have content. */
type Anchor = { id: string; label: string };

export async function AboutPage() {
  const [identityResult, influenceResult, identityData] = await Promise.all([
    readPublicOrUnavailable(getPublicIdentity()),
    readPublicOrUnavailable(getEditorial("influences")),
    readPublicOrUnavailable(getStructuredIdentity()),
  ]);
  if (!identityResult.ok) return "unavailable" in identityResult ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  if (!influenceResult.ok && "unavailable" in influenceResult) return <PublicUnavailable />;
  const identity = identityResult.data;
  const copy = await getSiteCopy();
  const sections = identity.sections;
  const chapters = sections.filter((item) => item.kind === "chapter");
  const milestones = sections.filter((item) => item.kind === "milestone");
  const philosophy = sections.filter((item) => ["philosophy", "value", "mission", "vision"].includes(item.kind));
  const pillars = sections.filter((item) => item.kind === "pillar");
  const acknowledgements = sections.filter((item) => item.kind === "acknowledgement");
  const influences = influenceResult.ok ? influenceResult.data : [];
  const anchors: Anchor[] = [
    { id: "introduction", label: "Introduction" },
    ...(chapters.length ? [{ id: "story", label: "Story" }] : []),
    ...(milestones.length ? [{ id: "timeline", label: "Timeline" }] : []),
    ...(philosophy.length ? [{ id: "philosophy", label: "Philosophy" }] : []),
    ...(pillars.length ? [{ id: "pillars", label: "Pillars" }] : []),
    ...(influences.length ? [{ id: "influences", label: "Influences" }] : []),
  ];
  const portrait = safeMediaUrl(identity.portrait?.url);
  const structured = optionalPublic(identityData);
  // Person and ProfilePage (JSON-LD): every property from published data; the topics come from the article index.
  const origin = structuredOrigin();
  const articleIndex = optionalPublic(await readPublicOrUnavailable(getArticleIndex()));
  const discovery = await readDiscovery();
  const person = origin && structured ? personNode({
    origin, name: structured.name, headline: structured.headline, description: structured.description,
    image: structured.portrait ?? undefined, sameAs: structured.same_as, skills: structured.skills,
    topics: (articleIndex?.topics ?? []).map((topic) => topic.name),
    education: structured.education.map((item) => item.name),
    credentials: structured.credentials.map((item) => ({ name: item.name, issuer: item.issuer, url: item.url })),
    experience: structured.experience, location: structured.location ?? "", email: structured.contact_email ?? "",
  }) : null;
  const profile = profilePageNode(origin ?? "", person, discovery.ok ? discovery.data.profile.updated : null);
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    {profile && <JsonLd value={profile} />}
    <div className="about-layout">
    <aside className="about-aside"><AboutContents anchors={anchors} /></aside>
    <div className="about-body">

    <section id="introduction" className="scroll-mt-28 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{identity.display_name}</h1>
        {identity.headline && <p className="editorial ds-muted mt-4 text-xl">{identity.headline}</p>}
        {identity.bio && <p className="ds-prose mt-8 whitespace-pre-wrap">{identity.bio}</p>}
      </div>
      {portrait && identity.portrait && <div className="relative aspect-[4/5] overflow-hidden rounded-xl">
        <Image src={portrait} alt={identity.portrait.alt} fill sizes="(min-width: 1024px) 320px, 100vw" className="object-cover" />
      </div>}
    </section>

    {chapters.length > 0 && <section id="story" className="scroll-mt-28 mt-16">
      <h2 className="text-3xl font-semibold">Story</h2>
      {chapters.map((item) => <article key={item.slug} className="border-t py-7" style={{ borderColor: "var(--border)" }}>
        <h3 id={`chapter-${item.slug}`} className="scroll-mt-28 text-2xl font-semibold">{item.title}</h3>
        {item.body && <p className="ds-prose mt-4 whitespace-pre-wrap">{item.body}</p>}
      </article>)}
    </section>}

    {milestones.length > 0 && <section id="timeline" className="scroll-mt-28 mt-16">
      <h2 className="text-3xl font-semibold">Timeline</h2>
      <ol aria-label="Milestones" className="about-timeline mt-6">{milestones.map((item) => {
        const date = DATE_FORMAT(item);
        return <li key={item.slug} id={`milestone-${item.slug}`}>
          {date ? <time dateTime={date} className="about-timeline-date">{date}</time> : <span className="about-timeline-date" aria-hidden="true" />}
          <div>
            <h3>{item.title}</h3>
            {item.body && <p className="whitespace-pre-wrap">{item.body}</p>}
          </div>
        </li>;
      })}</ol>
    </section>}

    {philosophy.length > 0 && <section id="philosophy" className="scroll-mt-28 mt-16">
      <h2 className="text-3xl font-semibold">Philosophy</h2>
      <dl className="about-definitions mt-6">{philosophy.map((item) => <div key={item.slug} id={`${item.kind}-${item.slug}`}>
        <dt>{KIND_LABEL[item.kind] !== item.title && <span className="about-kind">{KIND_LABEL[item.kind] ?? item.kind}</span>}{item.title}</dt>
        {item.body && <dd className="whitespace-pre-wrap">{item.body}</dd>}
      </div>)}</dl>
    </section>}

    {pillars.length > 0 && <section id="pillars" className="scroll-mt-28 mt-16">
      <h2 className="text-3xl font-semibold">Pillars</h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">{pillars.map((item) => <li key={item.slug} id={`pillar-${item.slug}`} className="ds-card">
        <h3 className="text-xl font-semibold">{item.title}</h3>
        {item.body && <p className="mt-2 whitespace-pre-wrap">{item.body}</p>}
      </li>)}</ul>
    </section>}

    {influences.length > 0 && <section id="influences" className="scroll-mt-28 mt-16">
      <h2 className="text-3xl font-semibold">Influences</h2>
      <p className="ds-muted mt-3">{copy("about.influences_note")}</p>
      <ul className="mt-6 grid gap-4">{influences.map((item) => <li key={item.slug} className="ds-card">
        <h3 className="text-xl font-semibold">{item.name}</h3>
        {item.category && <p className="ds-muted text-sm">{item.category}</p>}
        {item.contribution && <p className="mt-2">{item.contribution}</p>}
      </li>)}</ul>
    </section>}

    {acknowledgements.length > 0 && <section id="acknowledgements" className="scroll-mt-28 mt-16">
      <h2 className="text-3xl font-semibold">Acknowledgements</h2>
      {acknowledgements.map((item) => <article key={item.slug} className="border-t py-6" style={{ borderColor: "var(--border)" }}>
        <h3 className="text-xl font-semibold">{item.title}</h3>
        {item.body && <p className="ds-prose mt-3 whitespace-pre-wrap">{item.body}</p>}
      </article>)}
    </section>}
      </div>
    </div>
  </main>;
}
