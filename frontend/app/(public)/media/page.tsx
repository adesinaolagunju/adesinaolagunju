import { ProfessionalPage } from "@/components/public/professional-pages";
import { pageMetadata } from "@/lib/seo";
export const instant = false;

export function generateMetadata() { return pageMetadata("Media", "/media"); }
export default function Page() { return <ProfessionalPage section="media" />; }
