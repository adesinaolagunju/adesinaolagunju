import { IdentityPage } from "@/components/public/identity-page";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, getStructuredIdentity, pageMetadata, personSchema } from "@/lib/seo";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";

export async function generateMetadata() {
  const identity = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  return pageMetadata(identity ? `${identity.name} — Profile` : "Profile", "/profile",
    identity?.headline || identity?.description);
}
export const instant = false;
export default async function Page() {
  const identity = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  return <>{identity && <JsonLd value={{ "@context": "https://schema.org", "@type": "ProfilePage",
    "@id": canonical("/profile"), mainEntity: personSchema(identity) }} />}<IdentityPage mode="profile" /></>;
}
