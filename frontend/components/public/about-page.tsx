import Image from "next/image";
import { BookOpen, Briefcase, GraduationCap, Languages, MapPin, Sparkle } from "lucide-react";
import { Card } from "@/components/ui";
import { initialsOf, paragraphsOf, valueItems } from "@/lib/profile-pages";
import { extrasOrNone } from "@/lib/public-extras";
import { getPublicCareer } from "@/lib/public-career";
import type { PublicCareer } from "@/lib/career";
import { AboutContents } from "@/components/public/about-contents";
import { JsonLd } from "@/components/public/json-ld";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { safeExternalUrl, safeMediaUrl } from "@/lib/career";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { getPublicIdentity, type IdentitySection } from "@/lib/public-identity";
import { getEditorial } from "@/lib/public-editorial";
import { getStructuredIdentity, structuredOrigin } from "@/lib/seo";
import { personNode, profilePageNode } from "@/lib/structured-data";
import { getArticleIndex } from "@/lib/public-articles";
import { readDiscovery } from "@/lib/discovery";
import { getPublicSite, getSiteCopy, type PublicSite } from "@/lib/public-site";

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

const PREVIEW_PARAGRAPHS = 2;

async function optionalSite(): Promise<PublicSite | null> {
  try { const result = await getPublicSite(); return result.ok ? result.data : null; } catch { return null; }
}

async function optionalCareer(): Promise<PublicCareer | null> {
  try { const result = await getPublicCareer(); return result.ok ? result.data : null; } catch { return null; }
}

/** Quick facts from published data only: location, current role, latest study, languages. */
function quickFacts(site: PublicSite | null, career: PublicCareer | null, languages: string[]) {
  const current = career?.experiences.find((item) => item.is_current && !item.is_redacted);
  const study = career?.education[0];
  return [
    site?.contact.location ? { icon: MapPin, label: "Based in", value: site.contact.location } : null,
    current ? { icon: Briefcase, label: "Now", value: current.organization ? `${current.role}, ${current.organization}` : current.role } : null,
    study ? { icon: GraduationCap, label: "Studied", value: [study.degree, study.organization].filter(Boolean).join(", ") } : null,
    languages.length ? { icon: Languages, label: "Languages", value: languages.join(", ") } : null,
  ].filter((fact): fact is { icon: typeof MapPin; label: string; value: string } => fact !== null);
}

export async function AboutPage() {
  const [identityResult, influenceResult, identityData] = await Promise.all([
    readPublicOrUnavailable(getPublicIdentity()),
    readPublicOrUnavailable(getEditorial("influences")),
    readPublicOrUnavailable(getStructuredIdentity()),
  ]);
  if (!identityResult.ok) return "unavailable" in identityResult ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  if (!influenceResult.ok && "unavailable" in influenceResult) return <PublicUnavailable />;
  const identity = identityResult.data;
  const [copy, site, career, extras] = await Promise.all([getSiteCopy(), optionalSite(), optionalCareer(), extrasOrNone()]);
  const sections = identity.sections;
  const chapters = sections.filter((item) => item.kind === "chapter");
  const milestones = sections.filter((item) => item.kind === "milestone");
  const philosophy = sections.filter((item) => ["philosophy", "value", "mission", "vision"].includes(item.kind));
  const statements = philosophy.filter((item) => item.kind === "mission" || item.kind === "vision");
  const beliefs = philosophy.filter((item) => item.kind !== "mission" && item.kind !== "vision");
  const pillars = sections.filter((item) => item.kind === "pillar");
  const acknowledgements = sections.filter((item) => item.kind === "acknowledgement");
  const influences = influenceResult.ok ? influenceResult.data : [];
  const anchors: Anchor[] = [
    { id: "introduction", label: "Introduction" },
    ...(chapters.length ? [{ id: "story", label: copy("about.story_title") }] : []),
    ...(milestones.length ? [{ id: "timeline", label: copy("about.timeline_title") }] : []),
    ...(philosophy.length ? [{ id: "philosophy", label: copy("about.philosophy_title") }] : []),
    ...(pillars.length ? [{ id: "pillars", label: copy("about.pillars_title") }] : []),
    ...(influences.length ? [{ id: "influences", label: copy("about.influences_title") }] : []),
  ];
  const portrait = safeMediaUrl(identity.portrait?.url);
  const facts = quickFacts(site, career, extras.languages.map((item) => item.name));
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
  return <main id="main-content" tabIndex={-1} className="flex-1">
    {profile && <JsonLd value={profile} />}

    <section id="introduction" aria-labelledby="introduction-title" className="r7-hero about-hero">
      <div className="ui-container about-hero-inner">
        <div className="about-hero-text">
          <p className="ui-eyebrow">About</p>
          <h1 id="introduction-title" className="r7-title">{identity.display_name}</h1>
          {identity.headline && <p className="editorial r7-lede">{identity.headline}</p>}
          {identity.bio && paragraphsOf(identity.bio).map((paragraph, index) => <p key={index} className="about-bio">{paragraph}</p>)}
        </div>
        {(portrait || facts.length > 0) && <div className="about-hero-side">
          {portrait && identity.portrait && <div className="about-portrait">
            <Image src={portrait} alt={identity.portrait.alt} fill priority sizes="(min-width: 1024px) 360px, 100vw" className="object-cover" />
          </div>}
          {facts.length > 0 && <Card className="about-facts" aria-labelledby="about-facts-title">
            <h2 id="about-facts-title" className="about-facts-title">{copy("about.facts_title")}</h2>
            <dl>{facts.map((fact) => <div key={fact.label}>
              <dt><fact.icon aria-hidden="true" size={16} />{fact.label}</dt><dd>{fact.value}</dd>
            </div>)}</dl>
          </Card>}
        </div>}
      </div>
    </section>

    <div className="ui-container about-layout">
    <aside className="about-aside"><AboutContents anchors={anchors} /></aside>
    <div className="about-body">

    {chapters.length > 0 && <section id="story" aria-labelledby="story-title" className="about-section">
      <h2 id="story-title">{copy("about.story_title")}</h2>
      <ol className="about-chapters">{chapters.map((item, index) => {
        const paragraphs = paragraphsOf(item.body);
        const rest = paragraphs.slice(PREVIEW_PARAGRAPHS);
        return <li key={item.slug}><Card as="article" className="about-chapter" aria-labelledby={`chapter-${item.slug}`}>
          <p className="ui-eyebrow">Chapter {index + 1}</p>
          <h3 id={`chapter-${item.slug}`} className="about-chapter-title">{item.title}</h3>
          {paragraphs.slice(0, PREVIEW_PARAGRAPHS).map((paragraph, key) => <p key={key}>{paragraph}</p>)}
          {rest.length > 0 && <details className="about-more">
            <summary>{copy("about.continue_reading")}<span className="sr-only"> about {item.title}</span></summary>
            {rest.map((paragraph, key) => <p key={key}>{paragraph}</p>)}
          </details>}
        </Card></li>;
      })}</ol>
    </section>}

    {milestones.length > 0 && <section id="timeline" aria-labelledby="timeline-title" className="about-section">
      <h2 id="timeline-title">{copy("about.timeline_title")}</h2>
      <ol aria-label="Milestones" className="about-timeline">{milestones.map((item) => {
        const date = DATE_FORMAT(item);
        return <li key={item.slug} id={`milestone-${item.slug}`}>
          {date ? <time dateTime={date} className="about-timeline-date">{date}</time>
            : <span className="about-timeline-date is-empty" aria-hidden="true" />}
          <div className="about-timeline-card">
            <h3>{item.title}</h3>
            {item.body && <p>{item.body}</p>}
          </div>
        </li>;
      })}</ol>
    </section>}

    {philosophy.length > 0 && <section id="philosophy" aria-labelledby="philosophy-title" className="about-section">
      <h2 id="philosophy-title">{copy("about.philosophy_title")}</h2>
      {statements.length > 0 && <div className="about-statements">{statements.map((item) => <article key={item.slug} id={`${item.kind}-${item.slug}`} className="about-statement">
        <h3>{KIND_LABEL[item.kind] !== item.title && <span className="about-kind">{KIND_LABEL[item.kind]}</span>}{item.title}</h3>
        {item.body && <p>{item.body}</p>}
      </article>)}</div>}
      {beliefs.length > 0 && <div className="about-beliefs">{beliefs.map((item) => {
        const tiles = item.kind.startsWith("value") ? valueItems(item.body) : null;
        return <article key={item.slug} id={`${item.kind}-${item.slug}`} className="about-belief">
          <h3>{KIND_LABEL[item.kind] !== item.title && <span className="about-kind">{KIND_LABEL[item.kind] ?? item.kind}</span>}{item.title}</h3>
          {tiles ? <ul className="about-values">{tiles.map((tile) => <li key={tile}><Sparkle aria-hidden="true" size={16} />{tile}</li>)}</ul>
            : item.body && <p>{item.body}</p>}
        </article>;
      })}</div>}
    </section>}

    {pillars.length > 0 && <section id="pillars" aria-labelledby="pillars-title" className="about-section">
      <h2 id="pillars-title">{copy("about.pillars_title")}</h2>
      <ul className="about-pillars">{pillars.map((item, index) => <Card as="li" key={item.slug} id={`pillar-${item.slug}`}>
        <span className="about-pillar-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
        <h3 className="ui-card-title">{item.title}</h3>
        {item.body && <p>{item.body}</p>}
      </Card>)}</ul>
    </section>}

    {influences.length > 0 && <section id="influences" aria-labelledby="influences-title" className="about-section">
      <h2 id="influences-title">{copy("about.influences_title")}</h2>
      <p className="ds-muted about-note">{copy("about.influences_note")}</p>
      <ul className="about-influences">{influences.map((item) => {
        const url = safeExternalUrl(item.public_url);
        const bookUrl = safeExternalUrl(item.book_url);
        return <Card as="li" key={item.slug} className="about-influence">
          <span className="about-avatar" aria-hidden="true">{initialsOf(item.name)}</span>
          <div className="about-influence-body">
            <h3 className="ui-card-title">{url
              ? <a className="ds-link" href={url} target="_blank" rel="noopener noreferrer">{item.name}<span className="sr-only"> (opens in a new tab)</span></a>
              : item.name}</h3>
            {item.category && <p className="r7-meta">{item.category}</p>}
            {item.contribution && <p>{item.contribution}</p>}
            {item.book_title && (bookUrl
              ? <a className="about-book" href={bookUrl} target="_blank" rel="noopener noreferrer"><BookOpen aria-hidden="true" size={14} />{item.book_title}<span className="sr-only"> (opens in a new tab)</span></a>
              : <span className="about-book"><BookOpen aria-hidden="true" size={14} />{item.book_title}</span>)}
          </div>
        </Card>;
      })}</ul>
    </section>}

    {acknowledgements.length > 0 && <section id="acknowledgements" aria-labelledby="acknowledgements-title" className="about-section">
      <h2 id="acknowledgements-title">Acknowledgements</h2>
      {acknowledgements.map((item) => <article key={item.slug} className="about-acknowledgement">
        <h3>{item.title}</h3>
        {paragraphsOf(item.body).map((paragraph, key) => <p key={key}>{paragraph}</p>)}
      </article>)}
    </section>}
      </div>
    </div>
  </main>;
}
