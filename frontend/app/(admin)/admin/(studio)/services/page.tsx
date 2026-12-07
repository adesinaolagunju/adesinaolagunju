import type { Metadata } from "next";
import { ServicesEditor } from "@/components/admin/services/services-editor";

export const metadata: Metadata = { title: "Services · Studio" };

export default function ServicesRoute() {
  return <ServicesEditor />;
}
