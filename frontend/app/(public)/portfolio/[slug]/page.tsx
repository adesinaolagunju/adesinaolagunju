import { staticSlugParams } from "@/lib/discovery";
import type { Metadata } from "next";
import { CaseStudyPage } from "@/components/public/portfolio-pages";
import { getPublicProject } from "@/lib/public-portfolio";
import { optionalPublic, readPublic } from "@/lib/public-fetch";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, pageMetadata } from "@/lib/seo";

export const instant = false;
export async function generateStaticParams() {
  // Known published items are prerendered; unknown slugs still render on request.
  return staticSlugParams("project");
}


export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = (await params).slug;
  const result = await readPublic(getPublicProject(slug));
  if (!result.ok) return { title: "Case study not found", robots: { index: false } };
  const project = result.data;
  const url = canonical(`/portfolio/${encodeURIComponent(slug)}`);
  return { ...pageMetadata(project.title, `/portfolio/${encodeURIComponent(slug)}`, project.summary),
    ...(project.cover ? { openGraph: { title: project.title, description: project.summary, url,
      images: [{ url: project.cover.url, width: project.cover.width, height: project.cover.height, alt: project.cover.alt }] },
      twitter: { card: "summary_large_image", title: project.title, images: [project.cover.url] } } : {}) };
}

export default async function CaseStudyRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = optionalPublic(await readPublic(getPublicProject(slug)));
  const url = canonical(`/portfolio/${encodeURIComponent(slug)}`);
  const software = project && ["software", "web_app", "mobile_app"].includes(project.classification ?? "");
  return <>{project && <JsonLd value={{ "@context": "https://schema.org",
    "@type": software ? "SoftwareApplication" : project.classification === "website" ? "WebSite" : "CreativeWork", "@id": url,
    name: project.title, description: project.summary, url, ...(project.cover ? { image: project.cover.url } : {}),
    ...(software && project.application_category ? { applicationCategory: project.application_category } : {}),
    ...(software && project.operating_system ? { operatingSystem: project.operating_system } : {}) }} />}
    {project && <JsonLd value={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: canonical("/") },
      { "@type": "ListItem", position: 2, name: "Portfolio", item: canonical("/portfolio") },
      { "@type": "ListItem", position: 3, name: project.title, item: url },
    ] }} />}
    <CaseStudyPage slug={slug} /></>;
}
