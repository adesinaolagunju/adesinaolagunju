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

function ProjectCard({ project, featured = false, priority = false }: {
  project: PublicProjectSummary; featured?: boolean; priority?: boolean;
}) {
  return <article id={`project-${project.slug}`} className={`portfolio-card${featured ? " portfolio-card-featured" : ""}`}>
    <Link href={`/work/${project.slug}`} className="portfolio-card-link">
      <Cover project={project} priority={priority} />
      <div className="portfolio-card-body">
        <p className="ds-muted text-xs font-bold uppercase tracking-[.14em]">{project.category}{project.work_type ? <> · <span className="career-badge">{workTypeLabel(project.work_type)}</span></> : null}</p>
        <h2 className="mt-2 text-xl font-semibold">{project.title}</h2>
        {project.summary && <p className="ds-muted mt-2 text-sm">{project.summary}</p>}
        <p className="ds-muted mt-3 text-xs">{formatRange(project) || "Dates withheld"}</p>
        {project.technologies.length > 0 && <ul className="career-tags mt-3">{project.technologies.map((item) =>
          <li key={item.slug}>{item.name}</li>)}</ul>}
        <span className="ds-link mt-4 inline-block text-sm">Read case study</span>
      </div>
    </Link>
  </article>;
}

export function PortfolioGrid({ portfolio }: { portfolio: PublicPortfolio }) {
  const [category, setCategory] = useState("");
  const [technology, setTechnology] = useState("");
  const visible = useMemo(() => portfolio.projects.filter((project) =>
    (!category || project.category === category) &&
    (!technology || project.technologies.some((item) => item.slug === technology))),
  [portfolio.projects, category, technology]);
  const featured = visible.find((project) => project.featured);
  const rest = visible.filter((project) => project.slug !== featured?.slug);
  const countLabel = `${visible.length} case ${visible.length === 1 ? "study" : "studies"}`;

  return <>
    <div className="portfolio-filters" role="group" aria-label="Filter case studies">
      <div className="portfolio-filter-row"><span className="portfolio-filter-label">Category</span>
        <button type="button" className={`portfolio-chip${category === "" ? " is-active" : ""}`}
          aria-pressed={category === ""} onClick={() => setCategory("")}>All</button>
        {portfolio.categories.map((item) => <button key={item} type="button"
          className={`portfolio-chip${category === item ? " is-active" : ""}`}
          aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
      </div>
      <div className="portfolio-filter-row"><span className="portfolio-filter-label">Technology</span>
        <button type="button" className={`portfolio-chip${technology === "" ? " is-active" : ""}`}
          aria-pressed={technology === ""} onClick={() => setTechnology("")}>All</button>
        {portfolio.technologies.map((item) => <button key={item.slug} type="button"
          className={`portfolio-chip${technology === item.slug ? " is-active" : ""}`}
          aria-pressed={technology === item.slug} onClick={() => setTechnology(item.slug)}>{item.name}</button>)}
      </div>
      <p className="ds-muted text-sm" role="status">{countLabel}</p>
    </div>
    {visible.length === 0 ? <p className="ds-muted mt-8">No case studies match these filters.</p> :
      <div className="portfolio-grid">
        {featured && <ProjectCard key={featured.slug} project={featured} featured priority />}
        {rest.map((project) => <ProjectCard key={project.slug} project={project} />)}
      </div>}
  </>;
}
