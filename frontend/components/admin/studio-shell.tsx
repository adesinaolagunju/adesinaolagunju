"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { MediaLibrary } from "@/components/admin/media-library";
import { adminMutation } from "@/lib/studio-client";

const Toast = createContext<(message: string) => void>(() => {});
export const useStudioToast = () => useContext(Toast);
const links = [
  { label: "Overview", href: "/admin/dashboard" },
  { label: "Profiles", href: "/admin/profiles" },
  { label: "Writing", href: "/admin/writing" },
  { label: "Gallery", href: "/admin/gallery" },
  { label: "Initiatives", href: "/admin/professional" },
  { label: "Influences and services", href: "/admin/editorial" },
  { label: "Inbox", href: "/admin/inbox" },
  { label: "Newsletter", href: "/admin/newsletter" },
  { label: "Analytics and audit", href: "/admin/analytics" },
  { label: "Privacy", href: "/admin/privacy" },
  { label: "Security and recovery", href: "/admin/security" },
  { label: "Design system", href: "/admin/design-system" },
];

export function StudioShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [username, setUsername] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const menu = useRef<HTMLDetailsElement>(null);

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
    if (all && !window.confirm("Revoke all administrator sessions?")) return;
    try {
      const response = await adminMutation(all ? "revoke-all" : "logout");
      if (!response.ok) throw new Error();
      router.replace("/admin");
    } catch { setToast("Unable to sign out. Please retry."); }
  }
  const filtered = links.filter((link) => link.label.toLowerCase().includes(query.toLowerCase().trim()));
  function command(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && filtered[0]) {
      event.preventDefault();
      const link = document.querySelector<HTMLAnchorElement>(`.studio-nav a[href="${filtered[0].href}"]`);
      link?.click();
    }
  }
  const nav = (mobile = false) => <nav aria-label={mobile ? "Mobile studio navigation" : "Studio navigation"} className="studio-nav">
    {filtered.map((link) => <Link key={link.href} href={link.href} aria-current={pathname === link.href || pathname.startsWith(`${link.href}/`) ? "page" : undefined} onClick={mobile ? () => { if (menu.current) menu.current.open = false; } : undefined}>{link.label}</Link>)}
    {!filtered.length && <p className="ds-muted text-sm">No matching navigation.</p>}
  </nav>;
  if (error) return <main className="ds-container py-20"><p role="alert">{error}</p><button className="ds-button ds-button-secondary mt-4" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Retry</button></main>;
  if (!username) return <main id="studio-content" tabIndex={-1} className="ds-container py-20">
    <h1 className="sr-only">Studio</h1>
    <p role="status">Verifying session…</p>
  </main>;
  return <Toast.Provider value={setToast}>
    <a href="#studio-content" className="skip-link">Skip to studio content</a>
    <div className="studio-wrap">
      <aside className={`studio-sidebar ${collapsed ? "studio-collapsed" : ""}`}>
        <div className="studio-sidebar-top"><Link href="/admin/dashboard" className="studio-brand">Studio</Link><button type="button" className="studio-plain-button" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? "→" : "←"}</button></div>
        {!collapsed && <><label className="studio-search">Search navigation<input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={command} className="ds-input" placeholder="Find a section" /></label>{nav()}<div className="studio-media"><MediaLibrary /></div></>}
      </aside>
      <div className="studio-main">
        <header className="studio-topbar">
          <details ref={menu} className="studio-mobile" onKeyDown={(event) => { if (event.key === "Escape" && menu.current?.open) { event.preventDefault(); menu.current.open = false; menu.current.querySelector("summary")?.focus(); } }}>
            <summary>Menu</summary><div className="studio-mobile-panel"><label className="studio-search">Search navigation<input className="ds-input" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={command} /></label>{nav(true)}<MediaLibrary /></div>
          </details>
          <span className="studio-topbar-title">Admin Studio</span>
          <div className="studio-account"><span>{username}</span><button type="button" data-studio-navigation onClick={() => void signOut()} className="studio-plain-button">Sign out</button><button type="button" data-studio-navigation onClick={() => void signOut(true)} className="studio-plain-button">Sign out all</button></div>
        </header>
        <main id="studio-content" tabIndex={-1} className="studio-content">{children}</main>
      </div>
    </div>
    <div role="status" aria-live="polite" className="studio-toast">{toast && <p><span>{toast}</span> <button type="button" onClick={() => setToast("")}>Dismiss</button></p>}</div>
  </Toast.Provider>;
}
