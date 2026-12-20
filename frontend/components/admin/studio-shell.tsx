"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bell, Check, Home as HomeIcon, Inbox, ChevronsLeft, ChevronsRight, CircleAlert, CircleCheck, ExternalLink, LogOut, Menu as MenuIcon, Monitor, Moon, Plus, Search,
  ShieldCheck, Sun, UserRound, X,
} from "lucide-react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { leaveWithoutWarning, useStudioDirty } from "@/components/admin/ui/editor-shell";
import { CommandPalette, type CommandGroupData } from "@/components/ui/command-palette";
import { Dialog, DialogClose, SheetContent } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, MenuItem, MenuLabel, MenuSeparator, Popover } from "@/components/ui/menu";
import { PortalHost } from "@/components/ui/portal";
import { Tooltip } from "@/components/ui/tooltip";
import { adminMutation, studioRequest, useStudioActivity } from "@/lib/studio-client";
import { useSidebarCollapsed, useStudioMode, type StudioMode } from "@/lib/studio-mode";
import { currentScreen, isActive, matchCommands, QUICK_CREATE, STUDIO_NAV, STUDIO_NAV_ITEMS, STUDIO_SHORTCUTS } from "./studio-nav";
import { StudioHelpButton } from "./studio-help";

export { STUDIO_NAV } from "./studio-nav";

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

type Attention = { items: { reason_code: string }[]; counts: Record<string, number> };

/**
 * Unread inbox messages and the Needs-attention count, for the badges and the notifications panel. A failed read
 * shows no badge rather than a wrong count.
 */
function useStudioSignals(enabled: boolean) {
  const [unread, setUnread] = useState(0);
  const [attention, setAttention] = useState(0);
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
      .then((data) => { if (active) setUnread(data.results.filter((item) => item.status === "unread").length); })
      .catch(() => { if (active) setUnread(0); });
    return () => { active = false; };
  }, [enabled, version]);
  const refreshAttention = useCallback(() => {
    studioRequest<Attention>("/api/studio/attention")
      .then((data) => setAttention(data.items.length))
      .catch(() => setAttention(0));
  }, []);
  useEffect(() => { if (enabled) refreshAttention(); }, [enabled, refreshAttention]);
  return { unread, attention, refreshAttention };
}

const MODE_LABEL: Record<StudioMode, string> = { light: "Light", dark: "Dark", system: "Same as device" };
const MODE_ICON: Record<StudioMode, ReactNode> = { light: <Sun size={16} />, dark: <Moon size={16} />, system: <Monitor size={16} /> };

/**
 * Save state in the top bar: unsaved changes win over activity; otherwise everything is saved. Not a live region: each
 * editor already announces its own state, so screen readers would hear it twice.
 */
function SaveState({ activity }: { activity: number }) {
  const dirty = useStudioDirty();
  const state = dirty ? "dirty" : activity > 0 ? "working" : "saved";
  return <span className="studio-save-state" data-state={state}>
    {state === "working" && <><span className="ds-spinner" aria-hidden="true" />Working…</>}
    {state === "dirty" && <><CircleAlert size={14} aria-hidden="true" />Unsaved changes</>}
    {state === "saved" && <><CircleCheck size={14} aria-hidden="true" />All changes saved</>}
  </span>;
}

function StudioChrome({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const confirm = useConfirm();
  const [username, setUsername] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const { mode, setMode } = useStudioMode();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  // A notification is an object so that the same message shown twice still restarts the timer.
  const [toast, setToastState] = useState<{ id: number; text: string } | null>(null);
  const [signingOut, setSigningOut] = useState<"" | "one" | "all">("");
  const { unread, attention, refreshAttention } = useStudioSignals(Boolean(username));
  const activity = useStudioActivity();
  const setToast = useCallback((text: string) => setToastState({ id: Date.now() + Math.random(), text }), []);
  const dismissToast = useCallback(() => setToastState(null), []);
  const screen = currentScreen(pathname);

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

  // Ctrl+K / ⌘K opens the command palette anywhere in the Studio.
  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuery("");
        setPalette(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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

  const signOut = useCallback(async (all = false) => {
    if (signingOut) return;
    if (all && !(await confirm({ title: "Revoke all administrator sessions?", description: "Every signed-in browser and device is signed out, including this one.", confirmLabel: "Revoke all sessions", destructive: true }))) return;
    setSigningOut(all ? "all" : "one");
    try {
      const response = await adminMutation(all ? "revoke-all" : "logout");
      if (!response.ok) throw new Error();
      router.replace("/admin");
    } catch { setToast("Unable to sign out. Please retry."); setSigningOut(""); }
  }, [confirm, router, setToast, signingOut]);

  const paletteGroups = useMemo<CommandGroupData[]>(() => [
    { heading: "Go to", items: STUDIO_NAV_ITEMS.map((item) => ({ id: `go-${item.href}`, label: item.label, href: item.href,
      icon: <item.icon size={16} />, keywords: item.keywords?.split(" ") })) },
    { heading: "Create", items: QUICK_CREATE.map((item) => ({ id: `new-${item.href}-${item.label}`, label: item.label, href: item.href, icon: <item.icon size={16} /> })) },
    { heading: "More", items: STUDIO_SHORTCUTS.map((item) => ({ id: `more-${item.href}`, label: item.label, href: item.href,
      icon: <item.icon size={16} />, keywords: item.keywords?.split(" ") })) },
    { heading: "Actions", items: [
      { id: "view-site", label: "View site", hint: "New tab", icon: <ExternalLink size={16} />, onSelect: () => { setPalette(false); window.open("/", "_blank", "noopener"); } },
      ...(["light", "dark", "system"] as StudioMode[]).map((value) => ({ id: `mode-${value}`, label: `Studio theme: ${MODE_LABEL[value]}`,
        icon: MODE_ICON[value], keywords: ["dark", "light", "mode", "appearance"], onSelect: () => { setMode(value); setPalette(false); } })),
      { id: "sign-out", label: "Sign out", icon: <LogOut size={16} />, onSelect: () => { setPalette(false); void signOut(); } },
    ] },
  ], [setMode, signOut]);
  const visibleGroups = useMemo(() => paletteGroups.map((group) => ({ ...group, items: matchCommands(group.items, query) }))
    .filter((group) => group.items.length > 0), [paletteGroups, query]);

  const navList = (mobile: boolean) => <nav aria-label={mobile ? "Mobile studio navigation" : "Studio navigation"} className="studio-nav">
    {STUDIO_NAV.map((group, index) => <div key={group.group ?? `group-${index}`} className="studio-nav-group">
      {group.group ? <p className="studio-nav-heading">{group.group}</p> : index > 0 && <hr className="studio-nav-rule" />}
      {group.items.map((item) => {
        const active = isActive(pathname, item.href);
        const badge = item.badge === "inbox" && unread > 0
          ? <span className="studio-nav-badge" aria-label={`${unread} unread`}>{unread}</span> : null;
        const link = <Link href={item.href} aria-current={active ? "page" : undefined} className="studio-nav-link"
          onClick={mobile ? () => setDrawer(false) : undefined}>
          <item.icon size={18} aria-hidden="true" className="studio-nav-icon" />
          <span className={!mobile && collapsed ? "sr-only" : "studio-nav-label"}>{item.label}</span>
          {badge}
        </Link>;
        return <div key={item.href}>{!mobile && collapsed ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link}</div>;
      })}
    </div>)}
  </nav>;

  if (error) return <main className="ds-container py-20"><p role="alert">{error}</p><button className="ds-button ds-button-secondary mt-4" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Retry</button></main>;
  if (!username) return <main id="studio-content" tabIndex={-1} className="ds-container py-20">
    <h1 className="sr-only">Studio</h1>
    <p role="status">Verifying session…</p>
  </main>;

  const notificationsCount = unread + attention;
  const initial = username.charAt(0).toUpperCase() || "?";
  const openPalette = () => { setQuery(""); setPalette(true); };

  return <Toast.Provider value={setToast}>
    <a href="#studio-content" className="skip-link">Skip to studio content</a>
    {activity > 0 && <div className="studio-progress" role="progressbar" aria-label="Loading or saving" />}
    <div className="studio-wrap" data-collapsed={collapsed || undefined}>
      <aside className="studio-sidebar" aria-label="Studio sidebar">
        <div className="studio-sidebar-top">
          <Link href="/admin/dashboard" className="studio-brand"><span className="studio-brand-mark" aria-hidden="true">S</span><span className={collapsed ? "sr-only" : undefined}>Studio</span></Link>
          <IconButton variant="ghost" size="sm" label={collapsed ? "Expand navigation" : "Collapse navigation"} aria-expanded={!collapsed}
            icon={collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />} onClick={() => setCollapsed(!collapsed)} />
        </div>
        <button type="button" className="studio-search-button" onClick={openPalette} aria-keyshortcuts="Control+K Meta+K">
          <Search size={16} aria-hidden="true" /><span className={collapsed ? "sr-only" : "studio-search-text"}>Search<span className="sr-only"> the Studio</span></span>
          {!collapsed && <kbd className="studio-kbd" aria-hidden="true">Ctrl K</kbd>}
        </button>
        {navList(false)}
      </aside>
      <div className="studio-main">
        <header className="studio-topbar">
          <Dialog open={drawer} onOpenChange={setDrawer}>
            <IconButton className="studio-drawer-button" label="Menu" tooltip={false} icon={<MenuIcon size={20} />} aria-expanded={drawer} onClick={() => setDrawer(true)} />
            <SheetContent title="Studio menu" side="left" className="studio-drawer">
              <div className="studio-sidebar-top">
                <span className="studio-brand"><span className="studio-brand-mark" aria-hidden="true">S</span>Studio</span>
                <DialogClose asChild><IconButton variant="ghost" label="Close menu" tooltip={false} icon={<X size={20} />} /></DialogClose>
              </div>
              {navList(true)}
            </SheetContent>
          </Dialog>
          <div className="studio-crumbs">
            <span className="studio-crumb-root">Studio</span>
            {screen && <><span aria-hidden="true" className="studio-crumb-sep">/</span><span className="studio-topbar-title">{screen.label}</span>
              <StudioHelpButton href={screen.href} label={screen.label} /></>}
          </div>
          <SaveState activity={activity} />
          <div className="studio-actions">
            <IconButton variant="ghost" className="studio-mobile-only" label="Search the Studio" icon={<Search size={18} />} onClick={openPalette} />
            <a className="studio-view-site" href="/" target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>View site</span><span className="sr-only"> (opens in a new tab)</span></a>
            <Popover label="Notifications" onOpenChange={(open) => { if (open) refreshAttention(); }} className="studio-notifications"
              trigger={<button type="button" className="studio-icon-trigger" aria-label={notificationsCount ? `Notifications, ${notificationsCount} new` : "Notifications"}>
                <Bell size={18} aria-hidden="true" />{notificationsCount > 0 && <span className="studio-dot" aria-hidden="true">{notificationsCount > 9 ? "9+" : notificationsCount}</span>}
              </button>}>
              <p className="studio-pop-title">Notifications</p>
              {notificationsCount === 0 ? <p className="ds-muted text-sm">You are all caught up.</p> : <ul className="studio-pop-list">
                {unread > 0 && <li><Link href="/admin/inbox">{unread === 1 ? "1 unread message" : `${unread} unread messages`}</Link></li>}
                {attention > 0 && <li><Link href="/admin/dashboard#needs-attention">{attention === 1 ? "1 item needs attention" : `${attention} items need attention`}</Link></li>}
              </ul>}
            </Popover>
            <Menu label="Studio theme" trigger={<button type="button" className="studio-icon-trigger" aria-label={`Studio theme: ${MODE_LABEL[mode]}`}>{MODE_ICON[mode]}</button>}>
              <MenuLabel>Studio theme</MenuLabel>
              {(["light", "dark", "system"] as StudioMode[]).map((value) => <MenuItem key={value} icon={mode === value ? <Check size={16} /> : MODE_ICON[value]} onSelect={() => setMode(value)}>
                {MODE_LABEL[value]}{mode === value && <span className="sr-only"> (current)</span>}
              </MenuItem>)}
            </Menu>
            <Menu label="Account" trigger={<button type="button" className="studio-avatar" aria-label={`Account menu for ${username}`} aria-busy={Boolean(signingOut) || undefined}>{initial}</button>}>
              <MenuLabel>Signed in as {username}</MenuLabel>
              <MenuItem icon={<UserRound size={16} />} href="/admin/settings">Account settings</MenuItem>
              <MenuItem icon={<ShieldCheck size={16} />} href="/admin/settings?tab=security">Security</MenuItem>
              <MenuSeparator />
              <MenuItem icon={<LogOut size={16} />} disabled={Boolean(signingOut)} onSelect={() => void signOut()}>{signingOut === "one" ? "Signing out…" : "Sign out"}</MenuItem>
              <MenuItem icon={<LogOut size={16} />} destructive disabled={Boolean(signingOut)} onSelect={() => void signOut(true)}>{signingOut === "all" ? "Signing out…" : "Sign out everywhere"}</MenuItem>
            </Menu>
          </div>
        </header>
        <main id="studio-content" tabIndex={-1} className="studio-content">{children}</main>
      </div>
    </div>
    <nav aria-label="Studio shortcuts" className="studio-bottom-bar">
      <Link href="/admin/dashboard" aria-current={isActive(pathname, "/admin/dashboard") ? "page" : undefined}><HomeIcon size={20} aria-hidden="true" /><span>Home</span></Link>
      <Link href="/admin/inbox" aria-current={isActive(pathname, "/admin/inbox") ? "page" : undefined}><Inbox size={20} aria-hidden="true" /><span>Inbox{unread > 0 && <span className="sr-only">, {unread} unread</span>}</span>{unread > 0 && <span className="studio-dot" aria-hidden="true">{unread}</span>}</Link>
      <Menu label="Create" align="center" trigger={<button type="button"><Plus size={20} aria-hidden="true" /><span>New</span></button>}>
        {QUICK_CREATE.map((item) => <MenuItem key={item.label} icon={<item.icon size={16} />} href={item.href}>{item.label}</MenuItem>)}
      </Menu>
      <button type="button" onClick={openPalette}><Search size={20} aria-hidden="true" /><span>Search</span></button>
      <button type="button" onClick={() => setDrawer(true)}><MenuIcon size={20} aria-hidden="true" /><span>More</span></button>
    </nav>
    <CommandPalette open={palette} onOpenChange={setPalette} title="Search the Studio" inputLabel="Search screens and actions"
      placeholder="Go to a screen, create something, or run an action…" query={query} onQueryChange={setQuery} groups={visibleGroups} filter={false}
      empty="No screen or action matches." />
    <div role="status" aria-live="polite" className="studio-toast">{toast && <p key={toast.id}><span>{toast.text}</span> <button type="button" onClick={dismissToast}>Dismiss</button></p>}</div>
  </Toast.Provider>;
}

/** Applies the Studio's light/dark mode to the whole Studio, including dialogs and menus (they render inside it). */
function StudioTheme({ children }: { children: ReactNode }) {
  const { resolved } = useStudioMode();
  return <PortalHost className="studio-theme" attributes={{ "data-studio-mode": resolved }}>{children}</PortalHost>;
}

export function StudioShell({ children }: { children: ReactNode }) {
  return <StudioTheme><ConfirmProvider><StudioChrome>{children}</StudioChrome></ConfirmProvider></StudioTheme>;
}
