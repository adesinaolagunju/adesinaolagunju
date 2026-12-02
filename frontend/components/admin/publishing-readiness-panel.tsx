"use client";

import { useEffect, useState } from "react";
import { studioRequest } from "@/lib/studio-client";

type Check = {
  key: string;
  ok: boolean;
  label: string;
  fix: string;
  matches_site_profile_slug?: boolean;
  public_identity_count?: number;
  social_links_total?: number;
  social_links_public?: number;
};

type Readiness = {
  profile_id: number;
  slug: string;
  checks: Check[];
};

export function PublishingReadinessPanel({ profileId, refreshKey }: { profileId: string; refreshKey: number }) {
  const [data, setData] = useState<Readiness | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void studioRequest<Readiness>(`/api/studio/profiles/${profileId}?view=readiness`)
      .then((result) => { if (active) { setData(result); setError(""); } })
      .catch(() => { if (active) setError("Unable to load publishing readiness."); });
    return () => { active = false; };
  }, [profileId, refreshKey]);

  async function load() {
    try {
      const result = await studioRequest<Readiness>(`/api/studio/profiles/${profileId}?view=readiness`);
      setData(result);
      setError("");
    } catch {
      setError("Unable to load publishing readiness.");
    }
  }

  return <section className="ds-card space-y-4" aria-labelledby="publishing-readiness-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="publishing-readiness-title" className="text-lg font-semibold">Publishing readiness</h2>
      <button type="button" className="ds-link" onClick={() => void load()}>Refresh</button>
    </div>
    <p className="ds-muted text-sm">Checks what the public site needs before this profile can appear as expected.</p>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading readiness…</p>}
    {data && <ul className="space-y-3">
      {data.checks.map((check) => <li key={check.key} className="flex gap-3">
        <span aria-hidden="true" className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${check.ok ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>{check.ok ? "✓" : "!"}</span>
        <div>
          <p className="font-medium">
            <span className="sr-only">{check.ok ? "Ready: " : "Needs attention: "}</span>
            {check.label}
            {check.key === "site_profile_slug" && <span className="ds-muted font-normal"> — {check.matches_site_profile_slug ? "Matches" : "Does not match"}</span>}
            {check.key === "public_social_links" && typeof check.social_links_public === "number" && typeof check.social_links_total === "number" && <span className="ds-muted font-normal"> — {check.social_links_public} public / {check.social_links_total} total</span>}
            {check.key === "public_identity" && typeof check.public_identity_count === "number" && <span className="ds-muted font-normal"> — {check.public_identity_count} public</span>}
          </p>
          {!check.ok && <p className="ds-muted text-sm">{check.fix}</p>}
        </div>
      </li>)}
    </ul>}
  </section>;
}

export function useReadinessSlugMatch(data: Readiness | null): boolean | null {
  if (!data) return null;
  const check = data.checks.find((item) => item.key === "site_profile_slug");
  return typeof check?.matches_site_profile_slug === "boolean" ? check.matches_site_profile_slug : null;
}

export type { Readiness };
