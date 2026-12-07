import { AboutPage } from "@/components/public/about-page";
import { pageMetadata, routeDescription } from "@/lib/seo";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { getStructuredIdentity } from "@/lib/seo";
import { optionalPublic } from "@/lib/public-fetch";

export const instant = false;

export async function generateMetadata() {
  // Never throws: a failed read falls back to the generic title (phase 4b rule).
  const identity = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  const name = identity?.name || "this site";
  return pageMetadata(identity ? `About ${identity.name}` : "About", "/about", routeDescription([identity?.headline ?? "", identity?.description ?? ""], name));
}

export default function Page() {
  return <AboutPage />;
}
