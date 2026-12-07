import { publicName, routeDescription, cardImage, coverImage } from "@/lib/seo";
import type { Metadata } from "next";
import { CaseStudyPage } from "@/components/public/portfolio-pages";
import { getPublicPortfolio, getPublicProject, getPublicProjectMetadata } from "@/lib/public-portfolio";
import { staticParams } from "@/lib/static-params";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { JsonLd } from "@/components/public/json-ld";
import { breadcrumbNode, creativeWorkNode, partialDate } from "@/lib/structured-data";
import { canonical, pageMetadata, structuredOrigin } from "@/lib/seo";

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
  const origin = structuredOrigin();
  // CreativeWork for the case study (the cover, or the generated card, as the page's og:image).
  const image = project ? project.cover ? coverImage(project.cover.url, project.cover.alt) : cardImage("work", slug, project.title) : null;
  const dateCreated = project ? partialDate(project.start_precision, project.start_year, project.start_month, project.start_day) : null;
  const live = project?.links.find((link) => link.kind === "demo")?.url ?? null;
  const work = project && origin ? creativeWorkNode({
    origin, url, name: project.meta_title || project.title, description: project.meta_description || project.summary,
    image: image?.url, imageWidth: image?.width, imageHeight: image?.height, dateCreated,
    technologies: project.technologies.map((item) => item.name), liveUrl: live,
  }) : null;
  const trail = project && origin ? breadcrumbNode([{ name: "Home", url: canonical("/") }, { name: "Work", url: canonical("/work") },
    { name: project.title, url }]) : null;
  return <>{work && <JsonLd value={work} />}
    {trail && <JsonLd value={trail} />}
    <CaseStudyPage slug={slug} /></>;
}
