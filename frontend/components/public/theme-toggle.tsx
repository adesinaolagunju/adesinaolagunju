"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY } from "@/lib/theme-tokens";
import { IconButton } from "@/components/ui/icon-button";

// The current mode lives on <html data-theme> (set before paint by the colour-mode script in the root layout).
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";

/** Light/dark switch in the header. Light is the default; the choice is remembered in this browser. */
export function ThemeToggle() {
  // On the server (and the first client render) the button renders as "light"; it updates after hydration.
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  function toggle() {
    const next = !isDark();
    if (next) document.documentElement.setAttribute("data-theme", "dark");
    else document.documentElement.removeAttribute("data-theme");
    try { localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light"); } catch { /* storage off: this page only */ }
    listeners.forEach((listener) => listener());
  }
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  // The header's own square outline (public-icon-button) on the shared IconButton, which adds the tooltip (R3).
  return <IconButton label={label} className="public-icon-button" onClick={toggle} icon={dark ? <Sun size={20} /> : <Moon size={20} />} />;
}
