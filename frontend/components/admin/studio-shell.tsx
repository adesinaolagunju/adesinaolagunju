"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { leaveWithoutWarning } from "@/components/admin/ui/editor-shell";
import { adminMutation, studioRequest, useStudioActivity } from "@/lib/studio-client";

const Toast = createContext<(message: string) => void>(() => {});
export const useStudioToast = () => useContext(Toast);

const CARRIED_TOAST = "studio:toast";
/**
 * Go to another Studio page with a full page load and show `message` there. Used after a save, where the
 * in-app navigation could stall in development; a page load always moves.
 */
export function goWithToast(href: string, message: string) {
  try { window.sessionStorage.setItem(CARRIED_TOAST, message); } catch { /* storage off: the page still changes */ }
  leaveWithoutWarning();
  window.location.assign(href);
}

/** How long a notification stays on screen before it dismisses itself. */
export const TOAST_MS = 5000;

type NavItem = { label: string; href: string; badge?: "inbox" };
type NavGroup = { group?: string; items: NavItem[] };

/** The Studio map (phase 6a). Sidebar order: Dashboard, the content group, Inbox, Media, Settings. */
export const STUDIO_NAV: NavGroup[] = [
  { items: [{ label: "Dashboard", href: "/admin/dashboard" }] },
  { group: "Content", items: [
    { label: "Profile", href: "/admin/profile" },
    { label: "Experience", href: "/admin/experience" },
    { label: "Work", href: "/admin/work" },
    { label: "Insights", href: "/admin/insights" },
    { label: "Gallery", href: "/admin/gallery" },
    { label: "Initiatives", href: "/admin/initiatives" },
    { label: "Services", href: "/admin/services" },
    // Phase R10: shown on the site only when switched on in Site ▸ Features.
    { label: "Testimonials", href: "/admin/testimonials" },
    // Phase R10 part 2: stats, How I work, FAQ, awards and languages.
    { label: "More content", href: "/admin/more" },
    // Phase R10 part 3: the /speaking and /library pages.
    { label: "Speaking", href: "/admin/speaking" },
    { label: "Library", href: "/admin/library" },
  ] },
  { items: [{ label: "Inbox", href: "/admin/inbox", badge: "inbox" }] },
  { items: [{ label: "Media", href: "/admin/media" }] },
  // Phase R1: brand colours, fonts and dark mode for the public site.
  { group: "Site", items: [{ label: "Appearance", href: "/admin/appearance" }, { label: "Home page", href: "/admin/home-page" },
    { label: "Header & footer", href: "/admin/header-footer" }, { label: "Site text", href: "/admin/site-text" },
    { label: "Pages", href: "/admin/pages" }, { label: "Links page", href: "/admin/links" }, { label: "Features", href: "/admin/features" }] },
  { items: [{ label: "Settings", href: "/admin/settings" }] },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Unread inbox messages, for the badge. A failed read shows no badge rather than a wrong count. */
function useUnreadCount(enabled: boolean) {
  const [count, setCount] = useState(0);
  const [version, setVersion] = useState(0);
  // The inbox announces each change, so the badge follows read, archive and delete without a page reload.
  useEffect(() => {
    const bump = () => setVersion((current) => current + 1);
    window.addEventListener("studio:inbox-changed", bump);
    return () => window.removeEventListener("studio:inbox-changed", bump);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    studioRequest<{ results: { status: string }[] }>("/api/studio/contact-messages")
      .then((data) => { if (active) setCount(data.results.filter((item) => item.status === "unread").length); })
      .catch(() => { if (active) setCount(0); });
    return () => { active = false; };
  }, [enabled, version]);
  return count;
}

function StudioChrome({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const confirm = useConfirm();
  const [username, setUsername] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  // A notification is an object so that the same message shown twice still restarts the timer.
  const [toast, setToastState] = useState<{ id: number; text: string } | null>(null);
  const [signingOut, setSigningOut] = useState<"" | "one" | "all">("");
  const menu = useRef<HTMLDetailsElement>(null);
  const unread = useUnreadCount(Boolean(username));
  const activity = useStudioActivity();
  const setToast = useCallback((text: string) => setToastState({ id: Date.now() + Math.random(), text }), []);
  const dismissToast = useCallback(() => setToastState(null), []);

  // A message carried over from the previous page (see goWithToast).
  useEffect(() => {
    let carried: string | null = null;
    try { carried = window.sessionStorage.getItem(CARRIED_TOAST); window.sessionStorage.removeItem(CARRIED_TOAST); } catch { /* ignore */ }
    if (carried) { const text = carried.slice(0, 200); void Promise.resolve().then(() => setToast(text)); }
  }, [setToast]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(dismissToast, TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast, dismissToast]);

  useEffect(() => {
    let active = true;
    async function verify() {
      try {
        let response = await fetch("/api/admin/me", { cache: "no-store" });
        if (response.status === 401) {
          const refresh = await adminMutation("refresh");
          if (refresh.status === 401) { router.replace("/admin"); return; }
          if (!refresh.ok) throw new Error();
          response = await fetch("/api/admin/me", { cache: "no-store" });
        }
        if (response.status === 401) { router.replace("/admin"); return; }
        if (!response.ok) throw new Error();
        const data: { username: string } = await response.json();
        if (active) { setUsername(data.username); setError(""); }
      } catch { if (active) setError("Unable to verify your session. Check your connection and retry."); }
    }
    void verify();
    return () => { active = false; };
  }, [attempt, router]);

  async function signOut(all = false) {
    if (signingOut) return;
    if (all && !(await confirm({ title: "Revoke all administrator sessions?", description: "Every signed-in browser and device is signed out, including this one.", confirmLabel: "Revoke all sessions", destructive: true }))) return;
    setSigningOut(all ? "all" : "one");
    try {
      const response = await adminMutation(all ? "revoke-all" : "logout");
      if (!response.ok) throw new Error();
      router.replace("/admin");
    } catch { setToast("Unable to sign out. Please retry."); setSigningOut(""); }
  }

  const needle = query.toLowerCase().trim();
  const groups = STUDIO_NAV.map((group) => ({ ...group, items: group.items.filter((item) => item.label.toLowerCase().includes(needle)) }))
    .filter((group) => group.items.length > 0);
  const flat = groups.flatMap((group) => group.items);
  function command(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && flat[0]) {
      event.preventDefault();
      document.querySelector<HTMLAnchorElement>(`.studio-nav a[href="${flat[0].href}"]`)?.click();
    }
  }
  const nav = (mobile = false) => <nav aria-label={mobile ? "Mobile studio navigation" : "Studio navigation"} className="studio-nav">
    {groups.map((group, index) => <div key={group.group ?? `group-${index}`} className="grid gap-1">
      {group.group && <p className="ds-muted mt-3 text-xs font-bold uppercase tracking-[.14em]">{group.group}</p>}
      {group.items.map((item) => <Link key={item.href} href={item.href} aria-current={isActive(pathname, item.href) ? "page" : undefined}
        onClick={mobile ? () => { if (menu.current) menu.current.open = false; } : undefined} className="studio-nav-link flex items-center justify-between gap-2">
        <span>{item.label}</span>
        {item.badge === "inbox" && unread > 0 && <span className="rounded-full bg-sky-700 px-2 py-0.5 text-xs font-semibold text-white" aria-label={`${unread} unread`}>{unread}</span>}
      </Link>)}
    </div>)}
    {flat.length === 0 && <p className="ds-muted text-sm">No matching navigation.</p>}
  </nav>;

  if (error) return <main className="ds-container py-20"><p role="alert">{error}</p><button className="ds-button ds-button-secondary mt-4" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Retry</button></main>;
  if (!username) return <main id="studio-content" tabIndex={-1} className="ds-container py-20">
    <h1 className="sr-only">Studio</h1>
    <p role="status">Verifying session…</p>
  </main>;
  return <Toast.Provider value={setToast}>
    <a href="#studio-content" className="skip-link">Skip to studio content</a>
    {activity > 0 && <div className="studio-progress" role="progressbar" aria-label="Loading or saving" />}
    <div className="studio-wrap">
      <aside className={`studio-sidebar ${collapsed ? "studio-collapsed" : ""}`}>
        <div className="studio-sidebar-top"><Link href="/admin/dashboard" className="studio-brand">Studio</Link>
          <button type="button" className="studio-plain-button" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}>{collapsed ? "Expand" : "Collapse"} navigation</button></div>
        {!collapsed && <>
          <label className="studio-search">Find a section<input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={command} className="ds-input" placeholder="Find a section" /></label>
          {nav()}
        </>}
      </aside>
      <div className="studio-main">
        <header className="studio-topbar">
          <details ref={menu} className="studio-mobile" onKeyDown={(event) => { if (event.key === "Escape" && menu.current?.open) { event.preventDefault(); menu.current.open = false; menu.current.querySelector("summary")?.focus(); } }}>
            <summary>Menu</summary><div className="studio-mobile-panel">{nav(true)}</div>
          </details>
          <span className="studio-topbar-title">Admin Studio {activity > 0 && <span role="status" className="studio-working"><span className="ds-spinner" aria-hidden="true" />Working…</span>}</span>
          <div className="studio-account"><span>{username}</span>
            <button type="button" onClick={() => void signOut()} disabled={Boolean(signingOut)} aria-busy={signingOut === "one" || undefined} className="studio-plain-button">{signingOut === "one" ? "Signing out…" : "Sign out"}</button>
            <button type="button" onClick={() => void signOut(true)} disabled={Boolean(signingOut)} aria-busy={signingOut === "all" || undefined} className="studio-plain-button">{signingOut === "all" ? "Signing out…" : "Sign out everywhere"}</button></div>
        </header>
        <main id="studio-content" tabIndex={-1} className="studio-content">{children}</main>
      </div>
    </div>
    <div role="status" aria-live="polite" className="studio-toast">{toast && <p key={toast.id}><span>{toast.text}</span> <button type="button" onClick={dismissToast}>Dismiss</button></p>}</div>
  </Toast.Provider>;
}

export function StudioShell({ children }: { children: ReactNode }) {
  return <ConfirmProvider><StudioChrome>{children}</StudioChrome></ConfirmProvider>;
}
