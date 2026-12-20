"use client";

import { CircleHelp, ExternalLink } from "lucide-react";
import { Popover } from "@/components/ui/menu";
import { helpFor } from "@/lib/studio-help";

/** Phase R11 part 3: the "?" beside the screen title. Explains the screen and links to where it shows on the site. */
export function StudioHelpButton({ href, label }: { href: string; label: string }) {
  const help = helpFor(href);
  if (!help) return null;
  return <Popover label={`Help: ${label}`} align="start" className="studio-help"
    trigger={<button type="button" className="studio-icon-trigger studio-help-trigger" aria-label={`Help: ${label}`}><CircleHelp size={18} aria-hidden="true" /></button>}>
    <p className="studio-pop-title">{label}</p>
    <p className="text-sm">{help.summary}</p>
    <p className="studio-help-heading">Where it appears</p>
    {help.appears.length === 0
      ? <p className="ds-muted text-sm">Only in the Studio. Visitors never see this screen.</p>
      : <ul className="studio-help-list">
        {help.appears.map((item) => <li key={item.label}><a href={item.href} target="_blank" rel="noreferrer">
          {item.label}<ExternalLink size={12} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a></li>)}
      </ul>}
    {help.tips.length > 0 && <>
      <p className="studio-help-heading">Tips</p>
      <ul className="studio-help-tips">{help.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
    </>}
  </Popover>;
}
