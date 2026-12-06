import type { Metadata } from "next";
import { EditorialEditor } from "@/components/admin/editorial-editor";

export const metadata: Metadata = { title: "Services · Studio" };

export default function ServicesRoute() {
  return <EditorialEditor fixedKind="services" />;
}
