import { HomepageContent } from "@/components/public/homepage";
import { getHomepage } from "@/lib/public-home";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, getStructuredIdentity, pageMetadata } from "@/lib/seo";

export const instant = false;

export function generateMetadata() { return pageMetadata("Home", "/"); }

export default async function Home() {
  const data = await getHomepage();
  const identity = await getStructuredIdentity();
  if (data) return <><JsonLd value={{ "@context": "https://schema.org", "@type": "WebSite",
    "@id": `${canonical("/")}#website`, url: canonical("/"), name: data.name,
    ...(identity?.name === data.name ? { author: { "@id": `${canonical("/profile")}#person` } } : {}) }} />
    <HomepageContent data={data} /></>;
  return <main id="main-content" tabIndex={-1} className="ds-container py-20">
    <h1 className="text-3xl font-semibold">Welcome</h1>
    <p className="ds-muted mt-4">Published information is not available right now.</p>
  </main>;
}
