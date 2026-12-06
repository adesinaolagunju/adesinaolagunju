import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkEditor } from "@/components/admin/work/work-editor";

export const metadata: Metadata = { title: "Edit case study · Studio" };

export default async function EditCaseStudyRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  return <WorkEditor id={Number(id)} />;
}
