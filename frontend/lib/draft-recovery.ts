"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Phase R9 part 3: unsaved edits kept in this browser, so a closed tab, a crash or a lost connection does not lose
 * them. While a form has unsaved changes they are written to localStorage (a moment after the last change); when the
 * form opens again and a copy differs from the saved version, the editor offers to restore it. Saving or discarding
 * removes the copy. Nothing leaves the browser.
 */
export type StoredDraft<T> = { savedAt: string; revision: number | null; value: T };
type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

const PREFIX = "studio:draft:";
/** Copies older than this are ignored and removed. */
export const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

function storage(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

export function readDraft<T>(key: string, store: Storage | null = storage(), now = Date.now()): StoredDraft<T> | null {
  if (!store) return null;
  try {
    const raw = store.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft<T>;
    const age = now - Date.parse(parsed.savedAt);
    if (!parsed || typeof parsed.savedAt !== "string" || !("value" in parsed) || !(age >= 0 && age <= DRAFT_MAX_AGE_MS)) {
      store.removeItem(PREFIX + key);
      return null;
    }
    return parsed;
  } catch { return null; }
}

export function writeDraft<T>(key: string, value: T, revision: number | null, store: Storage | null = storage(), now = new Date()): void {
  try { store?.setItem(PREFIX + key, JSON.stringify({ savedAt: now.toISOString(), revision, value } satisfies StoredDraft<T>)); } catch { /* full or blocked: skip */ }
}

export function clearDraft(key: string, store: Storage | null = storage()): void {
  try { store?.removeItem(PREFIX + key); } catch { /* blocked: nothing to clear */ }
}

/** "at 14:32" today, otherwise "on 3 March at 14:32". */
export function draftTime(savedAt: string, now = new Date()): string {
  const date = new Date(savedAt);
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return date.toDateString() === now.toDateString() ? `at ${time}` : `on ${date.toLocaleDateString("en-GB", { day: "numeric", month: "long" })} at ${time}`;
}

/**
 * Keeps a copy of `value` while `dirty`, and returns the copy found when the editor opened (if it differs from the
 * saved version `saved`). `key` is null until the editor has loaded.
 */
export function useDraftRecovery<T>(key: string | null, value: T | null, saved: string, dirty: boolean, revision: number | null) {
  const [found, setFound] = useState<StoredDraft<T> | null>(null);
  const checked = useRef<string | null>(null);
  useEffect(() => {
    if (!key || checked.current === key) return;
    checked.current = key;
    const draft = readDraft<T>(key);
    setFound(draft && JSON.stringify(draft.value) !== saved ? draft : null);
  }, [key, saved]);
  useEffect(() => {
    // While the offer is open, the copy on disk is left alone (writing would replace it with the fresh form).
    if (!key || !dirty || value === null || found) return;
    const timer = window.setTimeout(() => writeDraft(key, value, revision), 800);
    return () => window.clearTimeout(timer);
  }, [key, value, dirty, revision, found]);
  return {
    found,
    /** Forget the offer (after Restore or Discard). Discard also removes the copy. */
    dismiss: (remove: boolean) => { if (remove && key) clearDraft(key); setFound(null); },
    clear: () => { if (key) clearDraft(key); },
  };
}
