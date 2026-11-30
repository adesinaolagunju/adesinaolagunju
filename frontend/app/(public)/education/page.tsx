import { pageMetadata } from "@/lib/seo";
import { CareerPage } from "@/components/public/career-pages";

export const instant = false;

export function generateMetadata() { return pageMetadata("Education", "/education"); }

export default function EducationPage() {
  return <CareerPage mode="education" />;
}
