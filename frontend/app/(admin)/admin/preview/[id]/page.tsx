import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { StatusChip } from "@/components/admin/status-chip";
import { IdentityPageContent } from "@/components/public/identity-page";
import { CareerPageContent } from "@/components/public/career-pages";
import { PortfolioPageContent } from "@/components/public/portfolio-pages";
import { normalizeProfilePreview } from "@/lib/profile-preview";
import type { PublicIdentity } from "@/lib/public-identity";

export const metadata: Metadata = { title: "Preview · Studio", robots: { index: false, follow: false, nocache: true } };
export const dynamic = "force-dynamic";

function identityData(data: ReturnType<typeof normalizeProfilePreview> & object): PublicIdentity {
  return {
    display_name: data.profile.display_name,
    headline: data.profile.headline,
    bio: data.profile.bio,
    portrait: data.portrait,
    sections: data.identity_sections.map(({ status, approved, is_private, publish_at, ...rest }) => { void status; void approved; void is_private; void publish_at; return rest; }),
  };
}

async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = (await cookies()).get("admin_access")?.value;
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!access || !secret || !/^[1-9]\d{0,9}$/.test(id)) {
    return <p>Sign in with an active administrator session to view this preview.</p>;
  }
  let response: Response;
  try {
    response = await fetch(new URL(`/api/v1/admin/profiles/${id}?view=preview`, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      headers: { "X-Internal-Auth": secret, Authorization: `Bearer ${access}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return <div className="space-y-3"><p>Preview is temporarily unavailable.</p><a className="ds-link" href={`/admin/preview/${id}`}>Retry preview</a></div>;
  }
  if (!response.ok) return <div className="space-y-3"><p>Preview is unavailable or your session has expired.</p><a className="ds-link" href={`/admin/preview/${id}`}>Retry preview</a></div>;
  const data = normalizeProfilePreview(await response.json().catch(() => null));
  if (!data) return <p>Preview data is unavailable.</p>;
  return (
    <article className="space-y-8">
      <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-900">
        <p className="font-semibold">Preview — not public</p>
        <p className="text-sm">This private admin preview may include unpublished drafts. Private source notes and confidential items are excluded. Do not share this URL publicly.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">{data.profile.display_name}</h1>
        <StatusChip status={data.profile.status} />
        <span className="ds-muted text-sm">Revision {data.profile.revision}</span>
      </div>
      <section aria-labelledby="preview-profile"><h2 id="preview-profile" className="sr-only">Profile preview</h2><IdentityPageContent mode="profile" identity={identityData(data)} preview /></section>
      {data.identity_sections.some((s) => s.kind === "chapter") && <section aria-labelledby="preview-story" className="border-t pt-10"><h2 id="preview-story" className="text-2xl font-semibold mb-6">My story preview</h2><IdentityPageContent mode="my-story" identity={identityData(data)} preview /></section>}
      {data.identity_sections.some((s) => s.kind === "milestone") && <section aria-labelledby="preview-journey" className="border-t pt-10"><h2 id="preview-journey" className="text-2xl font-semibold mb-6">Journey preview</h2><IdentityPageContent mode="journey" identity={identityData(data)} preview /></section>}
      {data.identity_sections.some((s) => ["philosophy","value","mission"].includes(s.kind)) && <section aria-labelledby="preview-philosophy" className="border-t pt-10"><h2 id="preview-philosophy" className="text-2xl font-semibold mb-6">Philosophy preview</h2><IdentityPageContent mode="philosophy" identity={identityData(data)} preview /></section>}
      {data.identity_sections.some((s) => ["vision","mission"].includes(s.kind)) && <section aria-labelledby="preview-vision" className="border-t pt-10"><h2 id="preview-vision" className="text-2xl font-semibold mb-6">Vision preview</h2><IdentityPageContent mode="vision" identity={identityData(data)} preview /></section>}
      {data.career && <section aria-labelledby="preview-career" className="border-t pt-10 space-y-10"><h2 id="preview-career" className="text-2xl font-semibold">Career preview</h2>{data.career.experiences.length > 0 && <CareerPageContent mode="experience" career={data.career} preview />}{data.career.education.length > 0 && <CareerPageContent mode="education" career={data.career} preview />}{data.career.skill_groups.length > 0 && <CareerPageContent mode="skills" career={data.career} preview />}{data.career.credentials.length > 0 && <CareerPageContent mode="certifications" career={data.career} preview />}</section>}
      {data.portfolio && <section aria-labelledby="preview-portfolio" className="border-t pt-10"><h2 id="preview-portfolio" className="text-2xl font-semibold mb-6">Portfolio preview</h2><PortfolioPageContent portfolio={data.portfolio} preview /></section>}
      <p><Link className="ds-link" href={`/admin/profiles/${id}`}>Back to profile</Link></p>
    </article>
  );
}

export default function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  return <main id="studio-content" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-6 py-16"><Suspense fallback={<p role="status">Loading preview…</p>}><Preview params={params} /></Suspense></main>;
}
