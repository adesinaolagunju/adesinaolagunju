"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { clip, orderChecks, type Check } from "@/lib/editor-checks";

/**
 * Phase R9: the editor side panel. Everything that is not the content itself: publishing, cover, checks, and how the
 * page looks in search results and when shared.
 */
export function PanelCard({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  const headingId = `${id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-panel`;
  return <section className="editor-panel-card" aria-labelledby={headingId}>
    <h2 id={headingId} className="editor-panel-title">{title}</h2>
    {children}
  </section>;
}

const ICON = { ok: <CircleCheck size={16} aria-hidden="true" />, warn: <CircleAlert size={16} aria-hidden="true" />, info: <Info size={16} aria-hidden="true" /> };
const TONE_WORD = { ok: "Done", warn: "Fix", info: "Tip" };

/** The checks, fixes first. `actions` adds a button under a check (by key), for example "Publish all sections". */
export function ChecksList({ checks, actions = {} }: { checks: Check[]; actions?: Record<string, ReactNode> }) {
  const ordered = orderChecks(checks);
  const fixes = ordered.filter((check) => check.tone === "warn").length;
  return <div className="grid gap-2">
    <p className="editor-checks-summary" data-ok={fixes === 0 || undefined}>{fixes === 0 ? "Ready to publish." : `${fixes} ${fixes === 1 ? "thing" : "things"} to fix before publishing.`}</p>
    <ul className="editor-checks">{ordered.map((check) => <li key={check.key} data-tone={check.tone}>
      {ICON[check.tone]}<span><span className="sr-only">{TONE_WORD[check.tone]}: </span>{check.text}{actions[check.key] && <span className="editor-check-action">{actions[check.key]}</span>}</span>
    </li>)}</ul>
  </div>;
}

/** Roughly how the page appears in a search result. */
export function SearchPreview({ title, url, description }: { title: string; url: string; description: string }) {
  return <figure className="editor-search-preview" aria-label="Search result preview">
    <p className="editor-search-url">{url}</p>
    <p className="editor-search-title">{clip(title || "Untitled", 65)}</p>
    <p className="editor-search-text">{description ? clip(description, 160) : <span className="ds-muted">No description yet.</span>}</p>
  </figure>;
}

/** Roughly how a shared link looks on social networks and in messaging apps. */
export function SocialPreview({ image, title, description, domain }: { image: string | null; title: string; description: string; domain: string }) {
  return <figure className="editor-social-preview" aria-label="Link preview when shared">
    <div className="editor-social-media">{image ? <Image src={image} alt="" fill sizes="360px" style={{ objectFit: "cover" }} unoptimized /> : <span>No image: the site&apos;s share image is used.</span>}</div>
    <div className="editor-social-body">
      <p className="editor-social-domain">{domain}</p>
      <p className="editor-social-title">{clip(title || "Untitled", 80)}</p>
      {description && <p className="editor-social-text">{clip(description, 110)}</p>}
    </div>
  </figure>;
}
