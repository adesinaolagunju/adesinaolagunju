import { HomepageContent } from "@/components/public/homepage";
import { getHomepage } from "@/lib/public-home";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, getStructuredIdentity, pageMetadata, routeDescription } from "@/lib/seo";
import { getPublicSite } from "@/lib/public-site";
import type { Metadata } from "next";

export const instant = false;

/** The home page uses the site title as an absolute title (the template is for other pages). */
export async function generateMetadata(): Promise<Metadata> {
  const site = optionalPublic(await readPublicOrUnavailable(getPublicSite()));
  const name = site?.display_name || "Home";
  const headline = site?.headline || "";
  const identity = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  const metadata = pageMetadata(name, "/", routeDescription([identity?.description ?? "", headline], name));
  return { ...metadata, title: { absolute: headline ? `${name} — ${headline}` : name } };
}

export default async function Home() {
  const result = await readPublicOrUnavailable(getHomepage());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const data = result.data;
  const identity = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  return <><JsonLd value={{ "@context": "https://schema.org", "@type": "WebSite",
    "@id": `${canonical("/")}#website`, url: canonical("/"), name: data.name,
    ...(identity?.name === data.name ? { author: { "@id": `${canonical("/about")}#person` } } : {}) }} />
    <HomepageContent data={data} /></>;
}
