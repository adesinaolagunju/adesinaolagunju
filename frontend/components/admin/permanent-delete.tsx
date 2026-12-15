"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BusyButton } from "@/components/admin/ui/busy-button";

/** A destructive action that requires typing DELETE before it will fire. */
export function PermanentDeleteButton({ itemName, onDelete, label = "Delete permanently" }: {
  itemName: string;
  onDelete: () => Promise<void>;
  label?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const restore = () => trigger.current?.focus();
    element.addEventListener("close", restore);
    return () => element.removeEventListener("close", restore);
  }, []);

  function close() {
    dialog.current?.close();
    setConfirmation("");
  }

  async function remove() {
    if (confirmation !== "DELETE") return;
    setBusy(true);
    try {
      await onDelete();
      close();
    } catch {
      // The surrounding editor reports the server error; keep the dialog open.
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button ref={trigger} type="button" className="ds-link text-sm mx-2" aria-haspopup="dialog"
        aria-label={`${label}: ${itemName}`} onClick={() => dialog.current?.showModal()}>{label}</button>
      <dialog ref={dialog} aria-labelledby={titleId} className="ds-dialog"
        onCancel={(event) => { event.preventDefault(); close(); }}>
        <h2 id={titleId} className="text-lg font-semibold">Delete permanently?</h2>
        <p className="ds-muted mt-3">
          “{itemName}” will be removed immediately and cannot be restored. Type <strong>DELETE</strong> to confirm.
        </p>
        <label className="ds-label mt-4">Confirmation
          <input className="ds-input" value={confirmation} autoComplete="off" spellCheck={false}
            onChange={(event) => setConfirmation(event.target.value)} />
        </label>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={close} className="ds-button ds-button-secondary" autoFocus>Cancel</button>
          <BusyButton disabled={confirmation !== "DELETE" || busy} busy={busy} busyText="Deleting…" onClick={() => void remove()}
            className="ds-button ds-button-primary">Delete permanently</BusyButton>
        </div>
      </dialog>
    </>
  );
}
