import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticlePreviewView } from "@/components/admin/insights/article-preview";

/** Opened in a new tab from the article editor. Never indexed. */
export const metadata: Metadata = { title: "Preview · Studio", robots: { index: false, follow: false } };

export default async function ArticlePreviewRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  return <ArticlePreviewView id={Number(id)} />;
}
