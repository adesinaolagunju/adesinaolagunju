import type { Metadata } from "next";
import { Suspense } from "react";
import { ArticleView } from "@/components/public/article-pages";
import { EmbedFrame, EmbedMessage } from "@/components/admin/preview/embed-frame";
import { PREVIEW_MESSAGE, previewArticle, validId } from "@/lib/admin-preview";

export const metadata: Metadata = { title: "Article preview · Studio", robots: { index: false, follow: false, nocache: true } };

/** Phase R9: the saved article as the public page will show it, for the preview frame in the Studio editor. */
async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validId(id)) return <EmbedMessage text={PREVIEW_MESSAGE["not-found"]} />;
  const result = await previewArticle(id);
  if (!result.ok) return <EmbedMessage text={PREVIEW_MESSAGE[result.reason]} />;
  return <EmbedFrame><ArticleView article={result.data} /></EmbedFrame>;
}

export default function InsightsEmbedPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<p role="status" className="p-8">Loading the preview…</p>}><Preview params={params} /></Suspense>;
}
