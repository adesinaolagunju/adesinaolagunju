"use client";

import { useEffect, useState } from "react";
import { studioRequest } from "@/lib/studio-client";

type Preview = { title: string; summary: string; sections: { title: string; body: string }[]; metrics: { label: string; value: string; claim_approved: boolean }[] };

/** The saved case study as the public page will show it (only approved metrics and public content). */
export function WorkPreviewView({ id }: { id: number }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    studioRequest<Preview>(`/api/studio/portfolio/projects/${id}/preview`)
      .then((data) => { if (active) setPreview(data); })
      .catch(() => { if (active) setError("Unable to load the preview. Save the case study and try again."); });
    return () => { active = false; };
  }, [id]);
  if (error) return <p role="alert" className="ds-container py-16">{error}</p>;
  if (!preview) return <p role="status" className="ds-container py-16">Loading the preview…</p>;
  return <main className="ds-container py-16">
    <p className="ds-muted text-sm">Preview of the saved version. Not public.</p>
    <h1 className="mt-4 text-4xl font-semibold">{preview.title}</h1>
    {preview.summary && <p className="mt-4 text-xl">{preview.summary}</p>}
    {(preview.sections ?? []).map((section, index) => <section key={index} className="mt-8"><h2 className="text-2xl font-semibold">{section.title}</h2><p className="mt-3 whitespace-pre-wrap">{section.body}</p></section>)}
    {(preview.metrics ?? []).filter((metric) => metric.claim_approved).map((metric, index) => <p key={index} className="mt-4"><strong>{metric.value}</strong> {metric.label}</p>)}
  </main>;
}
