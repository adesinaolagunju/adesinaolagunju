/** Pure helpers for the Work and case-study pages (phase R7). */
import type { PublicPortfolio, PublicProjectSummary } from "./portfolio";

/** A phone frame for mobile apps (the operating system names a phone platform), otherwise a browser window. */
export function frameFor(project: Pick<PublicProjectSummary, "operating_system">): "browser" | "phone" {
  return /\b(android|ios|iphone|ipados)\b/i.test(project.operating_system ?? "") ? "phone" : "browser";
}

/** Honest numbers for the Work hero, from the published list only. Zero counts are left out. */
export function workStats(portfolio: Pick<PublicPortfolio, "projects">): { value: number; label: string }[] {
  const projects = portfolio.projects;
  const ongoing = projects.filter((item) => item.is_ongoing).length;
  const clients = projects.filter((item) => item.work_type === "client").length;
  const technologies = new Set(projects.flatMap((item) => item.technologies.map((tech) => tech.slug))).size;
  return [
    { value: projects.length, label: projects.length === 1 ? "case study" : "case studies" },
    { value: ongoing, label: "ongoing" },
    { value: clients, label: clients === 1 ? "client project" : "client projects" },
    { value: technologies, label: technologies === 1 ? "technology" : "technologies" },
  ].filter((item) => item.value > 0);
}
