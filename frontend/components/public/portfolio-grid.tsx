"use client";

import Image from "next/image";
import Link from "next/link";
import { LayoutGrid, List } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Card, CardTitle, DeviceFrame } from "@/components/ui";
import { formatRange, portfolioMediaUrl, workTypeLabel, type PublicPortfolio, type PublicProjectSummary } from "@/lib/portfolio";
import { frameFor } from "@/lib/portfolio-view";

const TECH_CHIPS = 3;

/** The project's screenshot in a browser or phone frame (chosen from the project's platform), or a quiet placeholder. */
export function ProjectCover({ project, priority = false, sizes = "(min-width: 1024px) 40vw, 100vw" }: {
  project: Pick<PublicProjectSummary, "cover" | "operating_system" | "title">; priority?: boolean; sizes?: string;
}) {
  const url = portfolioMediaUrl(project.cover?.url);
  const kind = frameFor(project);
  return <DeviceFrame kind={kind} className="work-frame">
    {url && project.cover
      ? <Image sizes={sizes} className="work-shot" src={url} alt={project.cover.alt} width={Math.min(project.cover.width, 1200)}
        height={Math.min(project.cover.height, 800)} priority={priority} />
      : <div className="work-shot work-shot-empty" role="img" aria-label="No published screenshot"><span>{project.title}</span></div>}
  </DeviceFrame>;
}

function TechChips({ project }: { project: PublicProjectSummary }) {
  if (!project.technologies.length) return null;
  const shown = project.technologies.slice(0, TECH_CHIPS);
  const more = project.technologies.length - shown.length;
  return <ul className="r7-chips" aria-label="Technologies">
    {shown.map((item) => <li key={item.slug}>{item.name}</li>)}
    {more > 0 && <li className="r7-chip-more">+{more}<span className="sr-only"> more: {project.technologies.slice(TECH_CHIPS).map((item) => item.name).join(", ")}</span></li>}
  </ul>;
}

function When({ project }: { project: PublicProjectSummary }) {
  const range = formatRange(project);
  if (project.is_ongoing) return <Badge tone="success">{range ? `Ongoing since ${range.split(" – ")[0]}` : "Ongoing"}</Badge>;
  return range ? <span className="r7-meta r7-dates">{range}</span> : null;
}

function ProjectCard({ project, priority, readMore, wide }: { project: PublicProjectSummary; priority: boolean; readMore: string; wide: boolean }) {
  return <Card as="article" interactive padding="none" id={`project-${project.slug}`} className="work-card" data-wide={wide ? "" : undefined}>
    <div className="work-card-media"><ProjectCover project={project} priority={priority} sizes={wide ? "(min-width: 1024px) 66vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"} /></div>
    <div className="ui-card-body">
      <div className="work-card-kicker">
        {project.categories.length > 0 && <span className="ui-eyebrow">{project.categories.join(" · ")}</span>}
        {project.work_type && <Badge outline>{workTypeLabel(project.work_type)}</Badge>}
      </div>
      <CardTitle as="h2" href={`/work/${project.slug}`}>{project.title}</CardTitle>
      {project.summary && <p className="work-card-summary">{project.summary}</p>}
      <div className="work-card-foot"><When project={project} /><TechChips project={project} /></div>
      <span className="sr-only">{readMore}</span>
    </div>
  </Card>;
}

function ProjectRow({ project, readMore }: { project: PublicProjectSummary; readMore: string }) {
  return <article id={`project-${project.slug}`} className="work-row">
    <div className="work-row-text">
      <div className="work-card-kicker">
        {project.categories.length > 0 && <span className="ui-eyebrow">{project.categories.join(" · ")}</span>}
        {project.work_type && <Badge outline>{workTypeLabel(project.work_type)}</Badge>}
      </div>
      <h2 className="ui-card-title"><Link href={`/work/${project.slug}`}>{project.title}</Link></h2>
      {project.summary && <p>{project.summary}</p>}
      <div className="work-card-foot"><When project={project} /><TechChips project={project} /></div>
    </div>
    <Link className="ds-link work-row-link" href={`/work/${project.slug}`}>{readMore}<span className="sr-only"> about {project.title}</span></Link>
  </article>;
}

/**
 * The case-study list (phase R7): one row of category chips, a technology menu, grid or list view. Filtering happens in
 * the browser; without JavaScript every project is listed.
 */
export function PortfolioGrid({ portfolio, readMore = "Read the case study" }: { portfolio: PublicPortfolio; readMore?: string }) {
  const [category, setCategory] = useState("");
  const [technology, setTechnology] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const visible = useMemo(() => portfolio.projects.filter((project) =>
    (!category || project.categories.includes(category)) &&
    (!technology || project.technologies.some((item) => item.slug === technology))),
  [portfolio.projects, category, technology]);
  const filtered = Boolean(category || technology);
  const countLabel = `${visible.length} case ${visible.length === 1 ? "study" : "studies"}`;

  return <>
    <div className="work-filters" role="group" aria-label="Filter case studies">
      {portfolio.categories.length > 0 && <ul className="work-chips" aria-label="Category">
        <li><button type="button" className="work-chip" aria-pressed={category === ""} onClick={() => setCategory("")}>All</button></li>
        {portfolio.categories.map((item) => <li key={item}>
          <button type="button" className="work-chip" aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>
        </li>)}
      </ul>}
      <div className="work-tools">
        {portfolio.technologies.length > 0 && <label className="work-select">
          <span>Technology</span>
          <select className="ds-input" value={technology} onChange={(event) => setTechnology(event.target.value)}>
            <option value="">All technologies</option>
            {portfolio.technologies.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>}
        <div className="work-view" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")} aria-label="Grid view"><LayoutGrid aria-hidden="true" size={18} /></button>
          <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")} aria-label="List view"><List aria-hidden="true" size={18} /></button>
        </div>
      </div>
      <div className="work-count"><p className="r7-meta" role="status">{countLabel}</p>
        {filtered && <button type="button" className="ds-link work-clear" onClick={() => { setCategory(""); setTechnology(""); }}>Clear filters</button>}</div>
    </div>
    {visible.length === 0 ? <p className="ds-muted mt-8">No case studies match these filters.</p>
      : view === "grid"
        ? <div className="work-grid">{visible.map((project, index) =>
          <ProjectCard key={project.slug} project={project} readMore={readMore} priority={index === 0} wide={index === 0 && !filtered && visible.length > 2} />)}</div>
        : <div className="work-list">{visible.map((project) => <ProjectRow key={project.slug} project={project} readMore={readMore} />)}</div>}
  </>;
}
