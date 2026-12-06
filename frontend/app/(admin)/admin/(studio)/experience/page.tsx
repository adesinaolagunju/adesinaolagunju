import type { Metadata } from "next";
import { CareerEditor } from "@/components/admin/career-editor";

export const metadata: Metadata = { title: "Experience · Studio" };

export default function ExperienceRoute() {
  return <CareerEditor />;
}
