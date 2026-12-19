"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExternalLink, Monitor, RefreshCw, Smartphone } from "lucide-react";
import { Tabs } from "@/components/ui/tabs";
import { useStoredChoice } from "@/lib/studio-mode";

export type EditorPanelProps = {
  /** Cover, checks, search and share previews: everything that is not the content itself. */
  details: ReactNode;
  /** The Studio page that shows the saved item as the public page will (app/(admin)/admin/embed); null before the first save. */
  previewSrc: string | null;
  /** Changes after every save, so the preview reloads. */
  previewVersion: number;
  dirty: boolean;
};

const PANEL_KEY = "studio:editor-panel";
const WIDTH_KEY = "studio:preview-width";
/** The page is laid out at these widths, then scaled down to fit the panel. */
export const PREVIEW_WIDTHS = { desktop: 1024, phone: 390 } as const;

/**
 * Phase R9: the editor in two columns. The form on the left; on the right a sticky panel with two tabs, Details and
 * Preview. The chosen tab is remembered. Below 1100 px the panel sits under the form.
 */
export function EditorColumns({ panel, dirty, children }: { panel: Omit<EditorPanelProps, "dirty">; dirty: boolean; children: ReactNode }) {
  const [tab, setTab] = useStoredChoice(PANEL_KEY, "details", ["details", "preview"] as const);
  return <div className="editor-columns" data-panel={tab}>
    <div className="editor-main">{children}</div>
    <aside className="editor-panel" aria-label="Details and preview">
      <Tabs label="Side panel" value={tab} onValueChange={(value) => setTab(value === "preview" ? "preview" : "details")} items={[
        { value: "details", label: "Details", content: <div className="editor-panel-stack">{panel.details}</div> },
        { value: "preview", label: "Preview", content: <PreviewPane src={panel.previewSrc} version={panel.previewVersion} dirty={dirty} /> },
      ]} />
    </aside>
  </div>;
}

export function PreviewPane({ src, version, dirty }: { src: string | null; version: number; dirty: boolean }) {
  const [width, setWidth] = useStoredChoice(WIDTH_KEY, "desktop", ["desktop", "phone"] as const);
  const [reload, setReload] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const frameBox = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  useEffect(() => {
    const box = frameBox.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    observer.observe(box);
    return () => observer.disconnect();
  }, [src]);

  if (!src) return <p className="ds-muted text-sm">Save once to see the preview.</p>;
  const key = `${version}-${reload}`;
  const pageWidth = PREVIEW_WIDTHS[width];
  const scale = boxWidth ? Math.min(1, boxWidth / pageWidth) : 1;
  return <div className="editor-preview">
    <div className="editor-preview-bar">
      <div role="group" aria-label="Preview width" className="editor-preview-widths">
        <button type="button" className="editor-tool" aria-pressed={width === "desktop"} onClick={() => setWidth("desktop")}><Monitor size={16} aria-hidden="true" /><span>Desktop</span></button>
        <button type="button" className="editor-tool" aria-pressed={width === "phone"} onClick={() => setWidth("phone")}><Smartphone size={16} aria-hidden="true" /><span>Phone</span></button>
      </div>
      <button type="button" className="editor-tool" onClick={() => setReload((value) => value + 1)}><RefreshCw size={16} aria-hidden="true" /><span>Refresh</span></button>
      <a className="editor-tool" href={src} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>Open<span className="sr-only"> the preview in a new tab</span></span></a>
    </div>
    <p className="editor-preview-note" role="status">{dirty ? "You have unsaved changes. The preview shows the last saved version; press Ctrl S to save." : "Showing the saved version."}</p>
    <div ref={frameBox} className="editor-preview-box" data-width={width}>
      {loadedKey !== key && <p className="editor-preview-loading ds-muted text-sm">Loading the preview…</p>}
      <iframe key={key} src={src} title="Preview of the saved page" onLoad={() => setLoadedKey(key)}
        style={{ width: pageWidth, height: `${100 / scale}%`, transform: `scale(${scale})` }} />
    </div>
  </div>;
}
