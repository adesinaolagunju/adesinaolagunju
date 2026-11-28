"use client";

import { useRef } from "react";

export function ConfirmationDialog({ title, description, onConfirm }: {
  title: string;
  description: string;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="rounded border px-4 py-2">Continue</button>
      <dialog ref={dialog} aria-labelledby="confirmation-title" className="m-auto max-w-md rounded-lg p-6 text-black backdrop:bg-black/60">
        <h2 id="confirmation-title" className="text-lg font-semibold">{title}</h2>
        <p className="mt-3">{description}</p>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={() => dialog.current?.close()} className="rounded border px-4 py-2">Cancel</button>
          <button type="button" onClick={() => { dialog.current?.close(); onConfirm(); }} className="rounded bg-black px-4 py-2 text-white">Confirm</button>
        </div>
      </dialog>
    </>
  );
}
