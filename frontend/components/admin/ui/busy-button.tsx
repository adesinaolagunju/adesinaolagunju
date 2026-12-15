"use client";

import { useCallback, useRef, useState, type ButtonHTMLAttributes } from "react";

/**
 * Tracks one action at a time on a screen. `run(key, action)` marks `key` as pending until the action settles,
 * and ignores a second start while one is already running, so a double click cannot send the request twice.
 * Use `pending === key` on the button that started it, so only that button shows progress.
 */
export function useBusyAction() {
  const [pending, setPending] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async <T,>(key: string, action: () => Promise<T> | T): Promise<T | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setPending(key);
    try {
      return await action();
    } finally {
      running.current = false;
      setPending(null);
    }
  }, []);
  return { pending, run, busy: pending !== null };
}

/**
 * A button that shows progress while its action runs: a spinner, the busy text, and no second click.
 * The busy text is what a screen reader announces, because the button's name changes.
 */
export function BusyButton({ busy = false, busyText = "Working…", disabled, className, children, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; busyText?: string }) {
  return <button {...props} type={props.type ?? "button"} className={className} disabled={disabled || busy} aria-busy={busy || undefined}>
    {busy && <span className="ds-spinner" aria-hidden="true" />}
    {busy ? busyText : children}
  </button>;
}
