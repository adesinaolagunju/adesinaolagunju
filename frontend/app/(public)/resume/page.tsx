import { pageMetadata } from "@/lib/seo";
import { CareerPage } from "@/components/public/career-pages";

export const instant = false;

export function generateMetadata() { return pageMetadata("Résumé", "/resume"); }

export default function ResumePage() {
  return <CareerPage mode="resume" />;
}
