import { pageMetadata } from "@/lib/seo";
import { EditorialPage } from "@/components/public/editorial-pages";
export const instant = false;

export function generateMetadata() { return pageMetadata("Influences", "/influences"); }
export default function Page() { return <EditorialPage kind="influences" />; }
