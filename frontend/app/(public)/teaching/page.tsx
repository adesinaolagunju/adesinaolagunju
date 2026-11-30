import { ProfessionalPage } from "@/components/public/professional-pages";
import { pageMetadata } from "@/lib/seo";
export const instant = false;

export function generateMetadata() { return pageMetadata("Teaching", "/teaching"); }
export default function Page() { return <ProfessionalPage section="teaching" />; }
