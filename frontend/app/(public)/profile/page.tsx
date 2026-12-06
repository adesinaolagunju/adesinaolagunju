import { IdentityPage } from "@/components/public/identity-page";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, getStructuredIdentity, pageMetadata, personSchema } from "@/lib/seo";
import { optionalPublic, readPublic } from "@/lib/public-fetch";

export async function generateMetadata() {
  const identity = optionalPublic(await readPublic(getStructuredIdentity()));
  return pageMetadata(identity ? `${identity.name} — Profile` : "Profile", "/profile",
    identity?.headline || identity?.description);
}
export const instant = false;
export default async function Page() {
  const identity = optionalPublic(await readPublic(getStructuredIdentity()));
  return <>{identity && <JsonLd value={{ "@context": "https://schema.org", "@type": "ProfilePage",
    "@id": canonical("/profile"), mainEntity: personSchema(identity) }} />}<IdentityPage mode="profile" /></>;
}
