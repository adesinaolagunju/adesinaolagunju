import { IdentityPage } from "@/components/public/identity-page";
import { pageMetadata } from "@/lib/seo";
export function generateMetadata() { return pageMetadata("Journey", "/journey"); }
export const instant = false;
export default function Page() { return <IdentityPage mode="journey" />; }
