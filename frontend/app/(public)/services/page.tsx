import { ServicesPage } from "@/components/public/services-pages";
import { pageMetadata } from "@/lib/seo";

export const instant = false;

export function generateMetadata() { return pageMetadata("Services", "/services"); }

export default function Page() {
  return <ServicesPage />;
}
