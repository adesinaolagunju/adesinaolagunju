import { pageMetadata } from "@/lib/seo";
import { CareerPage } from "@/components/public/career-pages";

export const instant = false;

export function generateMetadata() { return pageMetadata("Experience", "/experience"); }

export default function ExperiencePage() {
  return <CareerPage mode="experience" />;
}
