"use client";

import { useEffect } from "react";

/**
 * Inside the Studio's preview frame, a link would replace the preview (or, for target=_top, the Studio). Every link
 * that leaves the page opens in a new tab instead; links to a part of the same page still scroll.
 */
export function PreviewLinkGuard() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      if (href.startsWith("#")) return;
      event.preventDefault();
      window.open(anchor.href, "_blank", "noopener,noreferrer");
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
