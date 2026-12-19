import type { Metadata } from "next";
import { DesignSystemPage } from "@/components/admin/design-system/design-system-page";
import { getPublicTheme } from "@/lib/public-theme";

export const metadata: Metadata = { title: "Components · Studio" };

export default async function DesignSystemRoute() {
  // The published theme, so the preview shows exactly what visitors get (light, and dark on request).
  return <DesignSystemPage theme={await getPublicTheme()} />;
}
