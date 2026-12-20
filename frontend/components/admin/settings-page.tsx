"use client";

import { ImportExportPanel } from "@/components/admin/import-export-panel";
import { SitePanel } from "@/components/admin/site-panel";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnalyticsPanel } from "@/components/admin/analytics-panel";
import { PrivacyPanel } from "@/components/admin/privacy-panel";
import { SecurityPanel } from "@/components/admin/security-panel";

const TABS = [
  { id: "security", label: "Security" },
  { id: "stats", label: "Site stats" },
  { id: "privacy", label: "Privacy" },
  { id: "site", label: "Site" },
  { id: "data", label: "Import & export" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Settings: Security, Site stats (analytics and audit log), Privacy, Site (R11: address, profiles, email) and Import & export (R11). The tab is kept in the address bar. */
export function SettingsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = TABS.some((item) => item.id === requested) ? (requested as Tab) : "security";
  function choose(next: Tab) {
    const query = new URLSearchParams(params.toString());
    query.set("tab", next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }
  return <div className="grid gap-8">
    <header><h1 className="text-3xl font-semibold">Settings</h1></header>
    <nav aria-label="Settings tabs" role="tablist" className="flex flex-wrap gap-2 border-b pb-3">
      {TABS.map((item) => <button key={item.id} role="tab" type="button" id={`tab-${item.id}`} aria-selected={tab === item.id}
        aria-controls={`panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} onClick={() => choose(item.id)}
        className={tab === item.id ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"}>{item.label}</button>)}
    </nav>
    <section role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="grid gap-6">
      {tab === "security" && <SecurityPanel />}
      {tab === "stats" && <AnalyticsPanel />}
      {tab === "privacy" && <PrivacyPanel />}
      {tab === "site" && <SitePanel />}
      {tab === "data" && <ImportExportPanel />}
      <p className="ds-muted text-sm"><Link className="ds-link" href="/admin/dashboard">Back to dashboard</Link></p>
    </section>
  </div>;
}
