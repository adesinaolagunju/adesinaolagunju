"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { studioRequest } from "@/lib/studio-client";

/**
 * The Studio manages one profile. This resolves its id for the editors that are scoped by profile
 * (experience, work). With no profile yet it points at the Profile page, where the owner creates it.
 */
export function SingleProfile({ children }: { children: (id: string) => ReactNode }) {
  const [state, setState] = useState<{ id: string | null; error: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    studioRequest<{ results: { id: number }[] }>("/api/studio/profiles")
      .then((data) => { if (active) setState({ id: data.results[0] ? String(data.results[0].id) : null, error: false }); })
      .catch(() => { if (active) setState({ id: null, error: true }); });
    return () => { active = false; };
  }, []);
  if (!state) return <p role="status" className="ds-muted">Loading…</p>;
  if (state.error) return <p role="alert" className="ds-card">Unable to load your profile. Check your connection and retry.</p>;
  if (!state.id) return <section className="ds-card grid gap-3"><p>You need a profile before adding content here.</p><div><Link className="ds-button ds-button-primary" href="/admin/profile">Create your profile</Link></div></section>;
  return <>{children(state.id)}</>;
}
