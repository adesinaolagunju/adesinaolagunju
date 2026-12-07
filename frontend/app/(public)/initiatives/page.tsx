import { pageMetadata, publicName, routeDescription } from "@/lib/seo";
import { InitiativesPage } from "@/components/public/professional-pages";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  return pageMetadata("Initiatives", "/initiatives", routeDescription(["Initiatives, teaching, speaking and media from ", name + " and what each one covers."], name));
}

export default function Page() {
  return <InitiativesPage />;
}
