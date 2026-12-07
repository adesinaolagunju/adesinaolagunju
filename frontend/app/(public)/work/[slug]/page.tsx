import { publicName, routeDescription, cardImage, coverImage } from "@/lib/seo";
import type { Metadata } from "next";
import { CaseStudyPage } from "@/components/public/portfolio-pages";
import { getPublicPortfolio, getPublicProject, getPublicProjectMetadata } from "@/lib/public-portfolio";
import { staticParams } from "@/lib/static-params";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, pageMetadata } from "@/lib/seo";

export const instant = false;

/** Every published case study is prebuilt. Never throws: a failed read prebuilds nothing and renders on request. */
export async function generateStaticParams() {
  const result = await readPublicOrUnavailable(getPublicPortfolio());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.projects.map((project) => project.slug));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = (await params).slug;
  const result = await getPublicProjectMetadata(slug);
  if (!result.ok) return "unavailable" in result ? { title: "Case study" } : { title: "Case study not found", robots: { index: false } };
  const project = result.data;
  // The search fields, when set, replace the title and summary in the page metadata.
  const title = project.meta_title || project.title;
  const name = await publicName();
  const path = `/work/${encodeURIComponent(slug)}`;
  const description = routeDescription([project.meta_description || project.summary, `Case study: ${project.title}, by ${name}.`], name);
  const image = project.cover ? coverImage(project.cover.url, project.cover.alt) : cardImage("work", slug, title);
  return pageMetadata(title, path, description, image);
}

export default async function CaseStudyRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = optionalPublic(await readPublicOrUnavailable(getPublicProject(slug)));
  const url = canonical(`/work/${encodeURIComponent(slug)}`);
  const software = project && ["software", "web_app", "mobile_app"].includes(project.classification ?? "");
  return <>{project && <JsonLd value={{ "@context": "https://schema.org",
    "@type": software ? "SoftwareApplication" : project.classification === "website" ? "WebSite" : "CreativeWork", "@id": url,
    name: project.title, description: project.summary, url, ...(project.cover ? { image: project.cover.url } : {}),
    ...(software && project.application_category ? { applicationCategory: project.application_category } : {}),
    ...(software && project.operating_system ? { operatingSystem: project.operating_system } : {}) }} />}
    {project && <JsonLd value={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: canonical("/") },
      { "@type": "ListItem", position: 2, name: "Work", item: canonical("/work") },
      { "@type": "ListItem", position: 3, name: project.title, item: url },
    ] }} />}
    <CaseStudyPage slug={slug} /></>;
}
