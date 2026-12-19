"use client";

import { useRef } from "react";

type AutoFocusHandler = ((event: Event) => void) | undefined;

/**
 * Radix returns focus only to its own <Dialog.Trigger>. Our dialogs are usually opened from code (a photo tile, a
 * "View certificate" link), so this remembers what had focus when the dialog opened and puts focus back there when
 * it closes. Caller handlers run first; if they call preventDefault, they own focus.
 */
export function useReturnFocus(onOpenAutoFocus?: AutoFocusHandler, onCloseAutoFocus?: AutoFocusHandler) {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus(event: Event) {
      const active = document.activeElement;
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus(event: Event) {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      const target = opener.current;
      opener.current = null;
      if (target?.isConnected) {
        event.preventDefault();
        target.focus();
      }
    },
  };
}
