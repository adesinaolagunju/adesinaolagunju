import type { ReactNode } from "react";
import { PublicShell } from "@/components/public/shell";
import { getPublicSite } from "@/lib/public-site";

export const instant = false;

export default async function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicShell site={await getPublicSite()}>{children}</PublicShell>;
}
