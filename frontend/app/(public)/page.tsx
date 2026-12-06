import { HomepageContent } from "@/components/public/homepage";
import { getHomepage } from "@/lib/public-home";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, getStructuredIdentity, pageMetadata } from "@/lib/seo";

export const instant = false;

export function generateMetadata() { return pageMetadata("Home", "/"); }

export default async function Home() {
  const result = await readPublicOrUnavailable(getHomepage());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const data = result.data;
  const identity = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  return <><JsonLd value={{ "@context": "https://schema.org", "@type": "WebSite",
    "@id": `${canonical("/")}#website`, url: canonical("/"), name: data.name,
    ...(identity?.name === data.name ? { author: { "@id": `${canonical("/profile")}#person` } } : {}) }} />
    <HomepageContent data={data} /></>;
}
