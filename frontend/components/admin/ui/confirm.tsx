"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { closeDialog } from "@/components/admin/ui/dialog-utils";

/** The Studio dialog for confirmations (in place of the browser prompt). Resolves true when confirmed, false when cancelled or Escape. */
export type ConfirmOptions = {
  title: string;
  /** Optional detail, shown under the title. */
  description?: string;
  /** The button that confirms, saying what will happen (e.g. "Archive article"). */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Destructive actions use a red confirm button. */
  destructive?: boolean;
};
type Pending = ConfirmOptions & { resolve: (value: boolean) => void };
type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirm = useCallback<Confirm>((options) => new Promise<boolean>((resolve) => {
    setPending((current) => { current?.resolve(false); return { ...options, resolve }; });
  }), []);
  function settle(value: boolean) {
    pending?.resolve(value);
    setPending(null);
  }
  return <ConfirmContext.Provider value={confirm}>
    {children}
    {pending && <ConfirmDialog key={pending.title + pending.description} pending={pending} onSettle={settle} />}
  </ConfirmContext.Provider>;
}

/** Ask the owner before an action. Usage: if (!(await confirm({ ... }))) return; */
export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside ConfirmProvider (the Studio shell provides it).");
  return confirm;
}

function ConfirmDialog({ pending, onSettle }: { pending: Pending; onSettle: (value: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof element.showModal === "function") element.showModal(); else element.setAttribute("open", "");
    cancel.current?.focus();
    return () => { closeDialog(element); returnTo?.focus(); };
  }, []);
  return <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={pending.description ? descriptionId : undefined} className="ds-dialog"
    onCancel={(event) => { event.preventDefault(); onSettle(false); }}>
    <h2 id={titleId} className="text-lg font-semibold">{pending.title}</h2>
    {pending.description && <p id={descriptionId} className="ds-muted mt-3 whitespace-pre-line">{pending.description}</p>}
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <button ref={cancel} type="button" className="ds-button ds-button-secondary" onClick={() => onSettle(false)}>{pending.cancelLabel ?? "Cancel"}</button>
      <button type="button" className={pending.destructive ? "ds-button studio-danger-button" : "ds-button ds-button-primary"}
        onClick={() => onSettle(true)}>{pending.confirmLabel ?? "Confirm"}</button>
    </div>
  </dialog>;
}
