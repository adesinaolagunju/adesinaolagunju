import type { Metadata } from "next";
import { Suspense } from "react";
export const metadata: Metadata = { title: "Preview · Studio" };
import { cookies } from "next/headers";
import { StatusChip } from "@/components/admin/status-chip";
import type { ProfilePreview } from "@/lib/content";

async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = (await cookies()).get("admin_access")?.value;
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!access || !secret || !/^[1-9]\d{0,9}$/.test(id)) {
    return <p>Sign in with an active administrator session to view this preview.</p>;
  }
  let response: Response;
  try {
    response = await fetch(new URL(`/api/v1/admin/profiles/${id}`, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      headers: { "X-Internal-Auth": secret, Authorization: `Bearer ${access}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return <p>Preview is temporarily unavailable.</p>;
  }
  if (!response.ok) return <p>Preview is unavailable or your session has expired.</p>;
  const data = await response.json() as ProfilePreview;
  return (
    <article className="space-y-5">
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl font-semibold">{data.display_name}</h1><StatusChip status={data.status} /></div>
      <p>{data.headline}</p>
      {data.bio && <p className="whitespace-pre-wrap">{data.bio}</p>}
      <p className="text-sm">Revision {data.revision} · {data.approved ? "Approved" : "Not approved"}</p>
    </article>
  );
}

export default function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  return <main id="studio-content" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-6 py-16"><Suspense fallback={<p role="status">Loading preview…</p>}><Preview params={params} /></Suspense></main>;
}
