import { IdentityPage } from "@/components/public/identity-page";
import { pageMetadata } from "@/lib/seo";
export function generateMetadata() { return pageMetadata("About", "/about"); }

export const instant = false;

export default function AboutPage() {
  return <IdentityPage mode="about" />;
}
