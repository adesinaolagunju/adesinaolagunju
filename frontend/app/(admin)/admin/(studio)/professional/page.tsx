import type { Metadata } from "next";
import { ProfessionalEditor } from "@/components/admin/professional-editor";
export const metadata: Metadata = { title: "Professional · Studio" };
export default function Page() { return <ProfessionalEditor />; }
