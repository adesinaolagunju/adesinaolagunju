import type { Metadata } from "next";
import { Suspense } from "react";
import { CaseStudyView } from "@/components/public/portfolio-pages";
import { EmbedFrame, EmbedMessage } from "@/components/admin/preview/embed-frame";
import { PREVIEW_MESSAGE, previewProject, validId } from "@/lib/admin-preview";
import { getSiteCopy } from "@/lib/public-site";

export const metadata: Metadata = { title: "Case study preview · Studio", robots: { index: false, follow: false, nocache: true } };

/** Phase R9: the saved case study as the public page will show it, for the preview frame in the Studio editor. */
async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validId(id)) return <EmbedMessage text={PREVIEW_MESSAGE["not-found"]} />;
  const [result, copy] = await Promise.all([previewProject(id), getSiteCopy()]);
  if (!result.ok) return <EmbedMessage text={PREVIEW_MESSAGE[result.reason]} />;
  return <EmbedFrame><CaseStudyView project={result.data} copy={copy} testimonials={[]} previous={null} next={null} /></EmbedFrame>;
}

export default function WorkEmbedPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<p role="status" className="p-8">Loading the preview…</p>}><Preview params={params} /></Suspense>;
}
