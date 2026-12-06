/** Closes a native dialog. jsdom has no close(), so the open attribute is removed there. */
export function closeDialog(element: HTMLDialogElement) {
  if (typeof element.close === "function") { if (element.open) element.close(); } else element.removeAttribute("open");
}
