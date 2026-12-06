import type { Metadata } from "next";
import { ProfessionalEditor } from "@/components/admin/professional-editor";

export const metadata: Metadata = { title: "Initiatives · Studio" };

export default function InitiativesRoute() {
  return <ProfessionalEditor />;
}
