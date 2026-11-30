import type { Metadata } from "next";
import { CareerEditor } from "@/components/admin/career-editor";
export const metadata: Metadata = { title: "Career · Studio" };

export default function CareerPage() {
  return <CareerEditor />;
}
