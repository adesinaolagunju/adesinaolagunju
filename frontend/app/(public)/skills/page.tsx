import { pageMetadata } from "@/lib/seo";
import { CareerPage } from "@/components/public/career-pages";

export const instant = false;

export function generateMetadata() { return pageMetadata("Skills", "/skills"); }

export default function SkillsPage() {
  return <CareerPage mode="skills" />;
}
