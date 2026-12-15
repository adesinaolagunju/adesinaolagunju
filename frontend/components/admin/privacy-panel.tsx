"use client";

import { useDocumentTitle } from "@/components/shared/use-document-title";
import { useEffect, useState } from "react";
import { Card, Field } from "@/components/design-system/primitives";
import { studioRequest } from "@/lib/studio-client";
import { BusyButton } from "@/components/admin/ui/busy-button";
import type { PrivacySnapshot } from "@/lib/analytics";

export function PrivacyPanel() {
  useDocumentTitle("Privacy");
  const [settings, setSettings] = useState<PrivacySnapshot | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    studioRequest<PrivacySnapshot>("/api/studio/privacy").then((value) => {
      if (active) { setSettings(value); setError(""); }
    }).catch(() => { if (active) setError("Privacy settings are unavailable. Check the connection and retry."); });
    return () => { active = false; };
  }, [attempt]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setMessage("");
    setSaving(true);
    try {
      const updated = await studioRequest<PrivacySnapshot>("/api/studio/privacy", "POST", {
        analytics_enabled: settings.analytics_enabled,
        analytics_retention_days: settings.analytics_retention_days,
        audit_retention_days: settings.audit_retention_days,
      });
      setSettings(updated);
      setMessage("Privacy settings saved. The public policy now reflects this configuration.");
    } catch {
      setError("Unable to save privacy settings. Please retry.");
    } finally { setSaving(false); }
  }

  return <div className="space-y-8">
    <header><p className="ds-muted text-xs font-bold uppercase tracking-widest">Configuration</p><h1 className="mt-2 text-3xl font-semibold">Privacy settings</h1>
      <p className="ds-muted mt-2">Controls the first-party aggregate analytics described by the public policy.</p></header>
    {error ? <Card><p role="alert">{error}</p><button className="ds-button ds-button-secondary mt-4" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Retry</button></Card> :
      !settings ? <p role="status">Loading privacy settings…</p> : <Card><form className="grid max-w-xl gap-5" onSubmit={save}>
        <label className="flex items-center gap-3"><input type="checkbox" className="ds-input w-auto"
          checked={settings.analytics_enabled}
          onChange={(event) => setSettings({ ...settings, analytics_enabled: event.target.checked })} />
          <span>Collect aggregate page views</span></label>
        <Field id="analytics-retention" label="Analytics retention (days)" type="number" min={1} max={365}
          value={settings.analytics_retention_days}
          onChange={(event) => setSettings({ ...settings, analytics_retention_days: Number(event.target.value) })} />
        <Field id="audit-retention" label="Audit retention (days)" type="number" min={30} max={3650}
          value={settings.audit_retention_days}
          onChange={(event) => setSettings({ ...settings, audit_retention_days: Number(event.target.value) })} />
        <p className="ds-muted text-sm">Deletion is never automatic. Run the explicit analytics retention command after review.</p>
        {message && <p role="status" className="text-sm">{message}</p>}
        <div><BusyButton className="ds-button ds-button-primary" type="submit" busy={saving} busyText="Saving…">Save settings</BusyButton></div>
      </form></Card>}
  </div>;
}
