"use client";

import Link from "next/link";
import { useConfirm } from "@/components/admin/ui/confirm";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { adminMutation, StudioError, studioRequest } from "@/lib/studio-client";
import { BusyButton } from "@/components/admin/ui/busy-button";

type Session = { id: string; created_at: string; expires_at: string; current: boolean };
type SecurityState = {
  two_factor_enabled: boolean;
  pending_two_factor: boolean;
  recovery_codes_remaining: number;
  sessions: Session[];
};
type Provision = { secret?: string; otpauth_uri?: string; recovery_codes: string[] };

export function SecurityPanel() {
  const confirm = useConfirm();
  const router = useRouter();
  const [state, setState] = useState<SecurityState | null>(null);
  const [provision, setProvision] = useState<Provision | null>(null);
  const [error, setError] = useState("");
  // The name of the action in progress (setup, enable, recovery, disable, revoke-session, revoke-all), or null.
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;

  async function load() {
    try {
      setState(await studioRequest<SecurityState>("/api/admin/security"));
      setError("");
    } catch {
      setError("Unable to load security settings. Check your connection and retry.");
    }
  }
  useEffect(() => {
    let active = true;
    async function initialLoad() {
      try {
        const data = await studioRequest<SecurityState>("/api/admin/security");
        if (active) { setState(data); setError(""); }
      } catch {
        if (active) setError("Unable to load security settings. Check your connection and retry.");
      }
    }
    void initialLoad();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>, action: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const code = String(form.get("code") ?? "");
    const sessionId = String(form.get("session_id") ?? "");
    const body = { action, ...(password ? { password } : {}), ...(code ? { code } : {}),
                   ...(sessionId ? { session_id: sessionId } : {}) };
    setPending(action);
    setError("");
    try {
      const result = await studioRequest<Provision | { ok: true }>("/api/admin/security", "POST", body);
      if ("recovery_codes" in result) setProvision(result);
      else setProvision(null);
      await load();
    } catch (cause) {
      setError(cause instanceof StudioError && cause.status === 401
        ? "Your session expired. Sign in again before changing security settings."
        : "That security change could not be completed. Verify your details and retry.");
    } finally {
      setPending(null);
    }
  }

  async function signOutAll() {
    if (!await confirm({ title: "Revoke every active administrator session, including this one?", confirmLabel: "Revoke", destructive: true })) return;
    setPending("revoke-all");
    try {
      const response = await adminMutation("revoke-all");
      if (response.ok) router.replace("/admin");
      else setError("Unable to revoke all sessions. Please retry.");
    } finally { setPending(null); }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold">Security and recovery</h1>
        <p className="ds-muted mt-2">Optional two-factor sign-in, one-time recovery codes, and active sessions. No public signup or password reset is provided.</p>
      </header>
      {error && <p role="alert">{error}</p>}
      {!state ? <p role="status">Loading security settings…</p> : <>
        <section className="ds-panel space-y-3">
          <h2 className="text-xl font-semibold">Two-factor authentication</h2>
          <p>Status: <strong>{state.two_factor_enabled ? "Enabled" : state.pending_two_factor ? "Setup pending" : "Not enabled"}</strong></p>
          <p>Unused recovery codes: {state.recovery_codes_remaining}</p>
          {!state.two_factor_enabled && <form onSubmit={(event) => void submit(event, "setup")} className="flex flex-wrap items-end gap-3">
            <label className="ds-label">Confirm password
              <input name="password" type="password" autoComplete="current-password" required className="ds-input" />
            </label>
            <BusyButton disabled={busy} busy={pending === "setup"} busyText="Creating…" className="ds-button ds-button-primary">Create setup key</BusyButton>
          </form>}
          {provision?.secret && <div className="space-y-2 rounded border p-4">
            <p>Add this secret to your authenticator app, then confirm with a current six-digit code.</p>
            <code className="block break-all">{provision.secret}</code>
            {provision.otpauth_uri && <code className="block break-all text-sm">{provision.otpauth_uri}</code>}
            <form onSubmit={(event) => void submit(event, "enable")} className="flex flex-wrap items-end gap-3">
              <label className="ds-label">Authenticator code
                <input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} pattern="[0-9]{6}" className="ds-input" />
              </label>
              <BusyButton disabled={busy} busy={pending === "enable"} busyText="Enabling…" className="ds-button ds-button-primary">Enable two-factor</BusyButton>
            </form>
          </div>}
          {provision?.recovery_codes && <div className="space-y-2 rounded border p-4">
            <p><strong>Save these recovery codes now.</strong> They are shown once and stored only as hashes.</p>
            <ul className="grid gap-1 font-mono text-sm sm:grid-cols-2">{provision.recovery_codes.map((code) => <li key={code}>{code}</li>)}</ul>
          </div>}
          {state.two_factor_enabled && <div className="grid gap-4 md:grid-cols-2">
            <form onSubmit={(event) => void submit(event, "recovery")} className="space-y-3 rounded border p-4">
              <h3 className="font-semibold">Replace recovery codes</h3>
              <label className="ds-label">Password<input name="password" type="password" required className="ds-input" /></label>
              <label className="ds-label">Authenticator or recovery code<input name="code" required maxLength={64} className="ds-input" /></label>
              <BusyButton disabled={busy} busy={pending === "recovery"} busyText="Generating…" className="ds-button ds-button-secondary">Generate new codes</BusyButton>
            </form>
            <form onSubmit={(event) => void submit(event, "disable")} className="space-y-3 rounded border p-4">
              <h3 className="font-semibold">Disable two-factor</h3>
              <label className="ds-label">Password<input name="password" type="password" required className="ds-input" /></label>
              <label className="ds-label">Authenticator or recovery code<input name="code" required maxLength={64} className="ds-input" /></label>
              <BusyButton disabled={busy} busy={pending === "disable"} busyText="Disabling…" className="ds-button ds-button-secondary">Disable two-factor</BusyButton>
            </form>
          </div>}
        </section>
        <section className="ds-panel space-y-3">
          <h2 className="text-xl font-semibold">Active sessions</h2>
          <p className="ds-muted text-sm">Sessions revoke immediately. Older refresh tokens cannot be reused after rotation or revocation.</p>
          <ul className="divide-y">
            {state.sessions.map((session) => <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="text-sm">
                {session.current ? "This browser" : session.id.slice(0, 8)} · created {new Date(session.created_at).toLocaleString()} · expires {new Date(session.expires_at).toLocaleString()}
              </span>
              <form onSubmit={(event) => void submit(event, "revoke-session")}>
                <input type="hidden" name="session_id" value={session.id} />
                <BusyButton disabled={busy || session.current} busy={pending === "revoke-session"} busyText="Revoking…" className="ds-button ds-button-secondary">Revoke</BusyButton>
              </form>
            </li>)}
            {!state.sessions.length && <li className="py-3">No active sessions.</li>}
          </ul>
          <BusyButton onClick={() => void signOutAll()} disabled={busy} busy={pending === "revoke-all"} busyText="Revoking…" className="ds-button ds-button-secondary">Revoke all sessions</BusyButton>
          <p><Link href="/admin/dashboard" className="ds-link">Return to overview</Link></p>
        </section>
      </>}
    </div>
  );
}
