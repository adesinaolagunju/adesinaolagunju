import { IdentityPage } from "@/components/public/identity-page";
import { pageMetadata } from "@/lib/seo";
export function generateMetadata() { return pageMetadata("My story", "/my-story"); }
export const instant = false;
export default function Page() { return <IdentityPage mode="my-story" />; }
