import type { Metadata } from "next";
import { AppearancePage } from "@/components/admin/appearance/appearance-page";

export const metadata: Metadata = { title: "Appearance · Studio" };

export default function AppearanceRoute() {
  return <AppearancePage />;
}
