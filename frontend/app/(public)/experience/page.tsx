import { pageMetadata, publicName, routeDescription } from "@/lib/seo";
import { ExperiencePage } from "@/components/public/career-pages";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  return pageMetadata("Experience", "/experience", routeDescription(["Roles, education, skills and verified credentials from ", name + " with the context behind each item."], name));
}

export default function Page() {
  return <ExperiencePage />;
}
