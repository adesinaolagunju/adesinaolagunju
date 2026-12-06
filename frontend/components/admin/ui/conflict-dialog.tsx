"use client";

import { useEffect, useId, useRef, useState } from "react";
import { closeDialog } from "@/components/admin/ui/dialog-utils";

/**
 * Shown on HTTP 409. The owner can reload the latest version, or copy their unsaved changes (as JSON) to
 * the clipboard before reloading.
 */
export function ConflictDialog({ open, unsaved, onReload, onClose }: {
  open: boolean;
  unsaved: unknown;
  onReload: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [copied, setCopied] = useState("");
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      if (typeof element.showModal === "function") element.showModal(); else element.setAttribute("open", "");
    }
    if (!open) closeDialog(element);
  }, [open]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(unsaved ?? {}, null, 2));
      setCopied("Copied your changes to the clipboard.");
    } catch {
      setCopied("Could not copy. Select the form text and copy it manually.");
    }
  }
  return <dialog ref={dialog} aria-labelledby={titleId} className="ds-dialog" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <h2 id={titleId} className="text-lg font-semibold">This item was changed in another tab or device.</h2>
    <p className="ds-muted mt-3">Reload the latest version to continue. Your unsaved changes are not applied automatically; copy them first if you want to keep them.</p>
    {copied && <p role="status" className="mt-3 text-sm">{copied}</p>}
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <button type="button" className="ds-button ds-button-secondary" onClick={() => void copy()}>Copy my changes</button>
      <button type="button" className="ds-button ds-button-primary" onClick={onReload}>Reload latest</button>
      <button type="button" className="ds-button ds-button-secondary" onClick={onClose}>Close</button>
    </div>
  </dialog>;
}
