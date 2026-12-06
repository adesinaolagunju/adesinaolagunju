import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { PublicShell } from "@/components/public/shell";
import { getPublicSite } from "@/lib/public-site";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicUnavailable } from "@/components/public/public-states";

export const instant = false;

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const result = await readPublicOrUnavailable(getPublicSite());
  if (!result.ok && "notFound" in result) notFound();
  // Without the site, the navigation cannot be built: show the outage copy instead of the page.
  if (!result.ok) return <PublicShell site={null}><PublicUnavailable /></PublicShell>;
  return <PublicShell site={result.data}>{children}</PublicShell>;
}
