import { ProfessionalPage } from "@/components/public/professional-pages";
import { pageMetadata } from "@/lib/seo";
export const instant = false;

export function generateMetadata() { return pageMetadata("Speaking", "/speaking"); }
export default function Page() { return <ProfessionalPage section="speaking" />; }
