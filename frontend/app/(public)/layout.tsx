import type { ReactNode } from "react";
import { PublicShell } from "@/components/public/shell";
import { getPublicSite } from "@/lib/public-site";
import { requirePublic, readPublic } from "@/lib/public-fetch";

export const instant = false;

export default async function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicShell site={requirePublic(await readPublic(getPublicSite()))}>{children}</PublicShell>;
}
