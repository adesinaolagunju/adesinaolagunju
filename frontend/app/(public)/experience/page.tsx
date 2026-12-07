import { JsonLd } from "@/components/public/json-ld";
import { ownerDisplayName, structuredOrigin } from "@/lib/seo";
import { webPageNode } from "@/lib/structured-data";
import { pageMetadata, publicName, routeDescription } from "@/lib/seo";
import { ExperiencePage } from "@/components/public/career-pages";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  return pageMetadata("Experience", "/experience", routeDescription(["Roles, education, skills and verified credentials from ", name + " with the context behind each item."], name));
}

export default async function Page() {
  const origin = structuredOrigin();
  const owner = await ownerDisplayName();
  const node = origin && owner ? webPageNode({ origin, path: "/experience", name: "Experience",
    description: `Roles, education, skills and verified credentials from ${owner}.` }) : null;
  return <>{node && <JsonLd value={node} />}<ExperiencePage /></>;
}
