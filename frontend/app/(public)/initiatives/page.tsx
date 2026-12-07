import { JsonLd } from "@/components/public/json-ld";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { getProfessional } from "@/lib/public-professional";
import { ownerDisplayName, structuredOrigin } from "@/lib/seo";
import { courseNode, eventNode, initiativeOrganizationId, initiativeOrganizationNode, videoNode } from "@/lib/structured-data";
import { pageMetadata, publicName, routeDescription } from "@/lib/seo";
import { InitiativesPage } from "@/components/public/professional-pages";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  return pageMetadata("Initiatives", "/initiatives", routeDescription(["Initiatives, teaching, speaking and media from ", name + " and what each one covers."], name));
}

export default async function Page() {
  const origin = structuredOrigin();
  const owner = await ownerDisplayName();
  const [initiativeRead, programmeRead, speakingRead, mediaRead] = await Promise.all([
    readPublicOrUnavailable(getProfessional("initiatives")), readPublicOrUnavailable(getProfessional("programmes")),
    readPublicOrUnavailable(getProfessional("speaking")), readPublicOrUnavailable(getProfessional("media")),
  ]);
  const initiatives = optionalPublic(initiativeRead) ?? [];
  const programmes = optionalPublic(programmeRead) ?? [];
  const speaking = optionalPublic(speakingRead) ?? [];
  const media = optionalPublic(mediaRead) ?? [];
  // Structured data needs the origin and the owner (the founder, performer and provider are the owner).
  const nodes: (Record<string, unknown> | null)[] = [];
  if (origin && owner) {
    const organisations = new Set<string>();
    for (const item of initiatives) {
      const node = initiativeOrganizationNode({ origin, slug: item.slug, name: item.title, description: item.description,
        url: item.public_url || null });
      if (node) { organisations.add(initiativeOrganizationId(origin, item.slug)); nodes.push(node); }
    }
    for (const item of programmes) {
      const providerId = item.initiative ? initiativeOrganizationId(origin, item.initiative.slug) : null;
      nodes.push(courseNode({ origin, slug: item.slug, name: item.title, description: item.description,
        providerId: providerId && organisations.has(providerId) ? providerId : null }));
    }
    for (const item of speaking) {
      nodes.push(eventNode({ origin, name: item.title, description: item.description, startDate: item.start_date,
        location: item.location ?? "", url: item.public_url || null }));
    }
    for (const item of media) {
      nodes.push(videoNode({ name: item.title, description: item.description, videoId: item.video_id, uploadDate: item.start_date }));
    }
  }
  return <>{nodes.map((node, index) => node && <JsonLd key={index} value={node} />)}<InitiativesPage /></>;
}
