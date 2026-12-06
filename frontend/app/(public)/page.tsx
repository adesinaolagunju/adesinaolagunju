import { HomepageContent } from "@/components/public/homepage";
import { getHomepage } from "@/lib/public-home";
import { optionalPublic, requirePublic, readPublic } from "@/lib/public-fetch";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, getStructuredIdentity, pageMetadata } from "@/lib/seo";

export const instant = false;

export function generateMetadata() { return pageMetadata("Home", "/"); }

export default async function Home() {
  const data = requirePublic(await readPublic(getHomepage()));
  const identity = optionalPublic(await readPublic(getStructuredIdentity()));
  return <><JsonLd value={{ "@context": "https://schema.org", "@type": "WebSite",
    "@id": `${canonical("/")}#website`, url: canonical("/"), name: data.name,
    ...(identity?.name === data.name ? { author: { "@id": `${canonical("/profile")}#person` } } : {}) }} />
    <HomepageContent data={data} /></>;
}
