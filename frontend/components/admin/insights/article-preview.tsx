"use client";

import { useEffect, useState } from "react";
import { studioRequest } from "@/lib/studio-client";
import type { ArticlePreview } from "@/lib/writing";

/** The saved version of the article as the public page will show it (the backend sanitises the HTML). */
export function ArticlePreviewView({ id }: { id: number }) {
  const [preview, setPreview] = useState<ArticlePreview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    studioRequest<ArticlePreview>(`/api/studio/writing/articles/${id}/preview`)
      .then((data) => { if (active) setPreview(data); })
      .catch(() => { if (active) setError("Unable to load the preview. Save the article and try again."); });
    return () => { active = false; };
  }, [id]);
  if (error) return <p role="alert" className="ds-container py-16">{error}</p>;
  if (!preview) return <p role="status" className="ds-container py-16">Loading the preview…</p>;
  return <main className="ds-container py-16">
    <p className="ds-muted text-sm">Preview of the saved version. Not public.</p>
    <h1 className="mt-4 text-4xl font-semibold">{preview.title}</h1>
    {preview.subtitle && <p className="mt-2 text-xl">{preview.subtitle}</p>}
    <div className="ds-prose mt-8" dangerouslySetInnerHTML={{ __html: preview.safe_html }} />
  </main>;
}
