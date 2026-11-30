"use client";

import { useEffect, useId, useRef } from "react";

export function ConfirmationDialog({ title, description, onConfirm }: {
  title: string;
  description: string;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const restore = () => trigger.current?.focus();
    element.addEventListener("close", restore);
    return () => element.removeEventListener("close", restore);
  }, []);

  return (
    <>
      <button ref={trigger} type="button" onClick={() => dialog.current?.showModal()}
        className="ds-button ds-button-secondary" aria-haspopup="dialog">Continue</button>
      <dialog ref={dialog} aria-labelledby={titleId} className="ds-dialog"
        onCancel={(event) => { event.preventDefault(); dialog.current?.close(); }}>
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        <p className="ds-muted mt-3">{description}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={() => dialog.current?.close()} className="ds-button ds-button-secondary" autoFocus>Cancel</button>
          <button type="button" onClick={() => { dialog.current?.close(); onConfirm(); }} className="ds-button ds-button-primary">Confirm</button>
        </div>
      </dialog>
    </>
  );
}
