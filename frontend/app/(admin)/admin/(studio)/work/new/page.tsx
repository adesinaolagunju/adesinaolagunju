import type { Metadata } from "next";
import { WorkEditor } from "@/components/admin/work/work-editor";

export const metadata: Metadata = { title: "New case study · Studio" };

export default function NewCaseStudyRoute() {
  return <WorkEditor />;
}
