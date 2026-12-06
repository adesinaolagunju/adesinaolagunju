import Image from "next/image";
import Link from "next/link";
import { getPublicIdentity, type IdentitySection, type PublicIdentity } from "@/lib/public-identity";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";

type Mode = "about" | "my-story" | "journey" | "philosophy" | "vision" | "profile";
const labels: Record<Mode, string> = {
  about: "About", "my-story": "My story", journey: "Journey", philosophy: "Philosophy", vision: "Vision", profile: "Profile",
};
function visible(mode: Mode, identity: PublicIdentity) {
  const kinds = identity.sections.map((section) => section.kind);
  if (mode === "about" || mode === "profile") return true;
  if (mode === "my-story") return kinds.includes("chapter");
  if (mode === "journey") return kinds.includes("milestone");
  if (mode === "philosophy") return kinds.some((kind) => ["philosophy", "value", "mission"].includes(kind));
  return kinds.some((kind) => ["vision", "mission"].includes(kind));
}
function formatDate(item: IdentitySection): string | null {
  if (!item.date_precision || item.year === null) return null;
  const year = String(item.year).padStart(4, "0");
  if (item.date_precision === "year") return year;
  if (item.month === null) return null;
  const month = String(item.month).padStart(2, "0");
  if (item.date_precision === "month") return `${year}-${month}`;
  return item.day === null ? null : `${year}-${month}-${String(item.day).padStart(2, "0")}`;
}
function Section({ item }: { item: IdentitySection }) {
  const date = formatDate(item);
  return <section id={`${item.kind}-${item.slug}`} className="scroll-mt-28 border-t py-7" style={{ borderColor: "var(--border)" }}>
    {date && <time dateTime={date} className="ds-muted text-sm">{date}</time>}
    <h2 className="mt-2 text-2xl font-semibold">{item.title}</h2>
    {item.body && <p className="ds-prose mt-4 whitespace-pre-wrap">{item.body}</p>}
  </section>;
}

export function IdentityPageContent({ mode, identity, preview = false }: { mode: Mode; identity: PublicIdentity; preview?: boolean }) {
  const matches = identity.sections.filter((section) => {
    if (mode === "my-story") return section.kind === "chapter";
    if (mode === "journey") return section.kind === "milestone";
    if (mode === "philosophy") return ["philosophy", "value", "mission"].includes(section.kind);
    if (mode === "vision") return ["vision", "mission"].includes(section.kind);
    if (mode === "about") return section.kind === "acknowledgement";
    return false;
  });
  const navigation = (Object.keys(labels) as Mode[]).filter((key) => visible(key, identity));
  const Main = preview ? "div" : "main";
  return <Main {...(!preview ? { id: "main-content", tabIndex: -1 } : {})} className={preview ? "" : "ds-container flex-1 py-16 sm:py-24"}>
    {!preview && <nav aria-label="Identity pages" className="mb-10 flex flex-wrap gap-x-5 gap-y-3">{navigation.map((key) => <Link key={key} className="ds-link text-sm" href={`/${key}`} aria-current={mode === key ? "page" : undefined}>{labels[key]}</Link>)}</nav>}
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div><p className="ds-muted text-xs font-bold uppercase tracking-[.18em]">{labels[mode]}</p><h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{mode === "about" || mode === "profile" ? identity.display_name : labels[mode]}</h1>
        {identity.headline && (mode === "about" || mode === "profile") && <p className="editorial ds-muted mt-4 text-xl">{identity.headline}</p>}
        {identity.bio && (mode === "about" || mode === "profile") && <p className="ds-prose mt-8 whitespace-pre-wrap">{identity.bio}</p>}
        {mode === "my-story" && matches.length > 0 && <nav aria-label="Chapters" className="my-8"><h2 className="text-lg font-semibold">Chapters</h2><ol className="mt-3 grid gap-2">{matches.map((item) => <li key={item.slug}><a className="ds-link" href={`#chapter-${item.slug}`}>{item.title}</a></li>)}</ol></nav>}
        {mode === "journey" && matches.length > 0 ? <ol aria-label="Timeline" className="mt-10">{matches.map((item) => <li key={item.slug}><Section item={item} /></li>)}</ol> : <div className="mt-10">{matches.map((item) => <Section key={`${item.kind}-${item.slug}`} item={item} />)}</div>}
        {!matches.length && !["about", "profile"].includes(mode) && <p className="ds-muted mt-8">No content has been published in this section yet.</p>}
      </div>
      {identity.portrait && <div className="relative aspect-[4/5] overflow-hidden rounded-xl"><Image src={identity.portrait.url} alt={identity.portrait.alt} fill sizes="(min-width: 1024px) 320px, 100vw" className="object-cover" /></div>}
    </div>
  </Main>;
}

export async function IdentityPage({ mode }: { mode: Mode }) {
  // Unknown profile -> 404. Backend trouble -> error page (never an empty 200).
  const result = await readPublicOrUnavailable(getPublicIdentity());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const identity = result.data;
  return <IdentityPageContent mode={mode} identity={identity} />;
}
