import type { ReactNode } from "react";
import { ThemeRoot } from "@/components/ui/portal";
import { PreviewLinkGuard } from "./preview-link-guard";

/** The page inside the Studio's preview frame: the published theme, a "not public" note, and no site header or footer. */
export function EmbedFrame({ children }: { children: ReactNode }) {
  return <ThemeRoot className="preview-embed">
    <PreviewLinkGuard />
    <p className="preview-embed-note" role="note">Preview of the saved version. Not public.</p>
    {children}
  </ThemeRoot>;
}

export function EmbedMessage({ text }: { text: string }) {
  return <ThemeRoot className="preview-embed"><main id="main-content" className="ds-container py-16"><p role="alert">{text}</p></main></ThemeRoot>;
}
