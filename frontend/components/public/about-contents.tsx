"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type AboutAnchor = { id: string; label: string };

/**
 * The About contents: a sticky list on desktop, a disclosure on mobile. The section in view is marked with
 * aria-current="location". Every link is a plain anchor, so the list works without JavaScript.
 */
export function AboutContents({ anchors }: { anchors: AboutAnchor[] }) {
  const [active, setActive] = useState(anchors[0]?.id ?? "");
  useEffect(() => {
    const sections = anchors.map((anchor) => document.getElementById(anchor.id)).filter((node): node is HTMLElement => Boolean(node));
    if (!sections.length || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    }, { rootMargin: "-20% 0px -65% 0px" });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [anchors]);
  const links = (
    <ul className="about-contents-list">
      {anchors.map((anchor) => <li key={anchor.id}>
        <Link href={`#${anchor.id}`} aria-current={active === anchor.id ? "location" : undefined}>{anchor.label}</Link>
      </li>)}
    </ul>
  );
  return <>
    <details className="about-contents-mobile">
      <summary>Contents</summary>
      <nav aria-label="Contents">{links}</nav>
    </details>
    <nav aria-label="Contents" className="about-contents-desktop">{links}</nav>
  </>;
}
