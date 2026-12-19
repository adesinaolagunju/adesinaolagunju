"use client";

import { useSyncExternalStore } from "react";

/**
 * The Studio's own light/dark mode (phase R8), separate from the public site's. "system" follows the device. The
 * choice is remembered in this browser only.
 */
export type StudioMode = "light" | "dark" | "system";
export const STUDIO_MODE_KEY = "studio:mode";
const SIDEBAR_KEY = "studio:sidebar";

const listeners = new Set<() => void>();
function notify() { listeners.forEach((listener) => listener()); }
function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  media?.addEventListener("change", listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    media?.removeEventListener("change", listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* storage off: this page only */ }
}

export function isStudioMode(value: unknown): value is StudioMode {
  return value === "light" || value === "dark" || value === "system";
}

function storedMode(): StudioMode {
  const value = read(STUDIO_MODE_KEY);
  return isStudioMode(value) ? value : "system";
}

function systemDark(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches);
}

/** The light/dark mode a choice resolves to. */
export function resolveStudioMode(mode: StudioMode, prefersDark: boolean): "light" | "dark" {
  if (mode === "system") return prefersDark ? "dark" : "light";
  return mode;
}

let memoryMode: StudioMode | null = null;
let memoryCollapsed: boolean | null = null;

export function useStudioMode(): { mode: StudioMode; resolved: "light" | "dark"; setMode: (mode: StudioMode) => void } {
  const mode = useSyncExternalStore(subscribe, () => memoryMode ?? storedMode(), () => "light" as StudioMode);
  const prefersDark = useSyncExternalStore(subscribe, systemDark, () => false);
  return {
    mode,
    resolved: resolveStudioMode(mode, prefersDark),
    setMode(next) { memoryMode = next; write(STUDIO_MODE_KEY, next); notify(); },
  };
}

/** Whether the desktop sidebar shows icons only. Remembered in this browser. */
export function useSidebarCollapsed(): [boolean, (collapsed: boolean) => void] {
  const collapsed = useSyncExternalStore(subscribe, () => memoryCollapsed ?? read(SIDEBAR_KEY) === "collapsed", () => false);
  return [collapsed, (next) => { memoryCollapsed = next; write(SIDEBAR_KEY, next ? "collapsed" : "expanded"); notify(); }];
}

const memoryChoices = new Map<string, string>();
/**
 * A remembered choice from a fixed list (for example a list's Cards or Table view), stored in this browser under `key`.
 * Falls back to `fallback` when nothing (or something unknown) is stored.
 */
export function useStoredChoice<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (value: T) => void] {
  const read = () => {
    const value = memoryChoices.get(key) ?? (() => { try { return window.localStorage.getItem(key); } catch { return null; } })();
    return (allowed as readonly string[]).includes(value ?? "") ? (value as T) : fallback;
  };
  const value = useSyncExternalStore(subscribe, read, () => fallback);
  return [value, (next) => { memoryChoices.set(key, next); write(key, next); notify(); }];
}
