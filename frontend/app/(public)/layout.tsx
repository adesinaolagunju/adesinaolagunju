import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { PublicShell } from "@/components/public/shell";
import { getPublicSite } from "@/lib/public-site";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicUnavailable } from "@/components/public/public-states";
import { getPublicTheme } from "@/lib/public-theme";
import { ThemeRoot } from "@/components/ui/portal";

export const instant = false;

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [result, theme] = await Promise.all([readPublicOrUnavailable(getPublicSite()), getPublicTheme()]);
  if (!result.ok && "notFound" in result) notFound();
  // `.site-theme` carries the published colours and fonts (light, and dark when the visitor chose it).
  // Without the site, the navigation cannot be built: show the outage copy instead of the page.
  // ThemeRoot is that wrapper; dialogs, tooltips and the lightbox render inside it, so they are themed too (R3).
  return <ThemeRoot>
    {result.ok
      ? <PublicShell site={result.data} darkMode={theme.allow_dark_mode}>{children}</PublicShell>
      : <PublicShell site={null} darkMode={theme.allow_dark_mode}><PublicUnavailable /></PublicShell>}
  </ThemeRoot>;
}
