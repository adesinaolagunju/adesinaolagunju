import { pageMetadata } from "@/lib/seo";
import { CareerPage } from "@/components/public/career-pages";

export const instant = false;

export function generateMetadata() { return pageMetadata("Certifications", "/certifications"); }

export default function CertificationsPage() {
  return <CareerPage mode="certifications" />;
}
