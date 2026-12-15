"use client";

import { createContext, useEffect, useId, useRef, type ReactNode } from "react";

/** True inside a FormDialog, so the editor frame can drop its page heading and put its actions in the footer. */
export const InDialogContext = createContext(false);

/**
 * The popup for add and edit forms: centred, with a fixed title bar and a scrolling body. Forms put their buttons in
 * a `.studio-dialog-actions` row, which stays at the bottom. The browser moves focus in and back and handles Escape.
 * A click outside does not close it, so a stray click cannot throw away typed text. Closing is the caller's decision,
 * so it can ask about unsaved changes first.
 */
export function FormDialog({ open, title, error, wide = false, onRequestClose, children }: {
  open: boolean;
  title: string;
  /** A problem with the last action, shown inside the popup (the page behind it is covered). */
  error?: string;
  wide?: boolean;
  onRequestClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // Browsers without showModal (and the jsdom test environment) get the plain open attribute instead.
    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  return <dialog ref={ref} aria-labelledby={titleId} className={wide ? "studio-dialog studio-dialog-wide" : "studio-dialog"}
    // React passes events up from dialogs opened inside this one (the image picker), so only react to our own.
    onCancel={(event) => { if (event.target !== ref.current) return; event.preventDefault(); onRequestClose(); }}>
    {open && <InDialogContext.Provider value={true}>
      <div className="studio-dialog-head">
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        <button type="button" className="studio-dialog-close" onClick={onRequestClose} aria-label="Close">
          <span aria-hidden="true">&times;</span>
        </button>
      </div>
      <div className="studio-dialog-body">
        {error && <p role="alert" className="studio-dialog-error">{error}</p>}
        {children}
      </div>
    </InDialogContext.Provider>}
  </dialog>;
}
