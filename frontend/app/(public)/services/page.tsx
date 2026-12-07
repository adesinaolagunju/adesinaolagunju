import { JsonLd } from "@/components/public/json-ld";
import { ownerDisplayName, structuredOrigin } from "@/lib/seo";
import { serviceNode } from "@/lib/structured-data";
import { ServicesPage } from "@/components/public/services-pages";
import { getServices } from "@/lib/public-editorial";
import { readPublicOrUnavailable, optionalPublic } from "@/lib/public-fetch";
import { pageMetadata, publicName, routeDescription } from "@/lib/seo";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  const services = optionalPublic(await readPublicOrUnavailable(getServices())) ?? [];
  const names = services.map((item) => item.name).slice(0, 5);
  return pageMetadata("Services", "/services", routeDescription(["Services offered by", name + ":", names.join(", ") + "."], name));
}

export default async function Page() {
  const origin = structuredOrigin();
  const owner = origin ? await ownerDisplayName() : null;
  const services = origin && owner ? optionalPublic(await readPublicOrUnavailable(getServices())) ?? [] : [];
  const nodes = services.map((item) => serviceNode({ origin: origin ?? "", slug: item.slug, name: item.name,
    description: item.summary, category: item.category }));
  return <>{nodes.map((node, index) => node && <JsonLd key={index} value={node} />)}<ServicesPage /></>;
}
