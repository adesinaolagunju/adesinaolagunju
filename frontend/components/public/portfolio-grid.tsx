"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatRange, portfolioMediaUrl, workTypeLabel, type PublicPortfolio, type PublicProjectSummary } from "@/lib/portfolio";

function Cover({ project, priority = false }: { project: PublicProjectSummary; priority?: boolean }) {
  const url = portfolioMediaUrl(project.cover?.url);
  if (!url || !project.cover) {
    return <div className="portfolio-cover portfolio-cover-empty" aria-label="No published screenshot">
      <span>Screenshot withheld</span>
    </div>;
  }
  return <Image sizes={"(min-width: 768px) 58vw, 100vw"} className="portfolio-cover" src={url} alt={project.cover.alt} width={Math.min(project.cover.width, 1200)}
    height={Math.min(project.cover.height, 800)} priority={priority} />;
}

function ProjectRow({ project, reversed = false, priority = false, readMore }: {
  project: PublicProjectSummary; reversed?: boolean; priority?: boolean; readMore: string;
}) {
  return <article id={`project-${project.slug}`} className={`portfolio-row${reversed ? " is-reversed" : ""}`}>
    <div className="portfolio-row-media"><Cover project={project} priority={priority} /></div>
    <div className="portfolio-row-text">
      <p className="ds-muted text-sm">{project.categories.join(" · ")}{project.work_type ? <> <span className="career-badge">{workTypeLabel(project.work_type)}</span></> : null}</p>
      <h2 className="text-2xl font-semibold"><Link href={`/work/${project.slug}`}>{project.title}</Link></h2>
      {project.summary && <p className="mt-1">{project.summary}</p>}
      {formatRange(project) && <p className="ds-muted text-sm">{formatRange(project)}</p>}
      {project.technologies.length > 0 && <ul className="portfolio-tech-list" aria-label="Technologies">{project.technologies.map((item) =>
        <li key={item.slug}>{item.name}</li>)}</ul>}
      <Link href={`/work/${project.slug}`} className="ds-link">{readMore}</Link>
    </div>
  </article>;
}

export function PortfolioGrid({ portfolio, readMore = "Read the case study" }: { portfolio: PublicPortfolio; readMore?: string }) {
  const [category, setCategory] = useState("");
  const [technology, setTechnology] = useState("");
  const visible = useMemo(() => portfolio.projects.filter((project) =>
    (!category || project.categories.includes(category)) &&
    (!technology || project.technologies.some((item) => item.slug === technology))),
  [portfolio.projects, category, technology]);
  const countLabel = `${visible.length} case ${visible.length === 1 ? "study" : "studies"}`;

  return <>
    <div className="portfolio-filters" role="group" aria-label="Filter case studies">
      <div className="portfolio-filter-row"><span className="portfolio-filter-label">Category</span>
        <button type="button" className="portfolio-toggle"
          aria-pressed={category === ""} onClick={() => setCategory("")}>All</button>
        {portfolio.categories.map((item) => <button key={item} type="button"
          className="portfolio-toggle"
          aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
      </div>
      <div className="portfolio-filter-row"><span className="portfolio-filter-label">Technology</span>
        <button type="button" className="portfolio-toggle"
          aria-pressed={technology === ""} onClick={() => setTechnology("")}>All</button>
        {portfolio.technologies.map((item) => <button key={item.slug} type="button"
          className="portfolio-toggle"
          aria-pressed={technology === item.slug} onClick={() => setTechnology(item.slug)}>{item.name}</button>)}
      </div>
      <p className="ds-muted text-sm" role="status">{countLabel}</p>
    </div>
    {visible.length === 0 ? <p className="ds-muted mt-8">No case studies match these filters.</p> :
      <div className="portfolio-rows">
        {visible.map((project, index) => <ProjectRow readMore={readMore} key={project.slug} project={project} reversed={index % 2 === 1} priority={index === 0} />)}
      </div>}
  </>;
}
