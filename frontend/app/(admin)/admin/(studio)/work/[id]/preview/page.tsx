import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkPreviewView } from "@/components/admin/work/work-preview";

/** Opened in a new tab from the case-study editor. Never indexed. */
export const metadata: Metadata = { title: "Preview · Studio", robots: { index: false, follow: false } };

export default async function WorkPreviewRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  return <WorkPreviewView id={Number(id)} />;
}
