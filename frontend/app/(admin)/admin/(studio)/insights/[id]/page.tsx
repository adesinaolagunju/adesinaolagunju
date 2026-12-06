import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InsightsEditor } from "@/components/admin/insights/insights-editor";

export const metadata: Metadata = { title: "Edit article · Studio" };

export default async function EditArticleRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  return <InsightsEditor id={Number(id)} />;
}
