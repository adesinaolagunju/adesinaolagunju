import type { Metadata } from "next";
import { InitiativesEditor } from "@/components/admin/initiatives/initiatives-editor";

export const metadata: Metadata = { title: "Initiatives · Studio" };

export default function InitiativesRoute() {
  return <InitiativesEditor />;
}
