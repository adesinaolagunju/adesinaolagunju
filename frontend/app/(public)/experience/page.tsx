import { ExperiencePage } from "@/components/public/career-pages";
import { pageMetadata } from "@/lib/seo";

export const instant = false;

export function generateMetadata() { return pageMetadata("Experience", "/experience"); }

export default function Page() {
  return <ExperiencePage />;
}
