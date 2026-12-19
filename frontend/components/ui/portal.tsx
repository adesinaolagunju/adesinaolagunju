"use client";

import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "./cn";

const PortalContainer = createContext<HTMLElement | null>(null);

/**
 * Where dialogs, sheets, tooltips and the lightbox render. Inside a ThemeRoot they render into it, so they carry the
 * published theme and dark mode (the theme is scoped to `.site-theme`). Elsewhere (the Studio) they render into
 * <body> with the Studio's own colours.
 */
export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainer) ?? undefined;
}

/**
 * A wrapper that is also the container for overlays opened inside it, so they inherit its CSS variables (phase R8:
 * the Studio's light/dark theme). `attributes` are passed to the element (for example `data-studio-mode`).
 */
export function PortalHost({ className, attributes, children }: { className?: string; attributes?: Record<string, string>; children: ReactNode }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  return <div ref={setElement} className={className} {...attributes}>
    <PortalContainer.Provider value={element}>{children}</PortalContainer.Provider>
  </div>;
}

/**
 * The public site's themed wrapper (`.site-theme`), also the container for overlays opened inside it. Fixed-position
 * overlays appended here do not affect the page layout.
 */
export function ThemeRoot({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  return <div ref={setElement} className={cn("site-theme", className)} style={style}>
    <PortalContainer.Provider value={element}>{children}</PortalContainer.Provider>
  </div>;
}
