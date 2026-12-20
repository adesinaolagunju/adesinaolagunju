"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Globe, Mail, TriangleAlert, Users } from "lucide-react";
import { useDocumentTitle } from "@/components/shared/use-document-title";
import { StatusChip } from "@/components/admin/status-chip";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { TextField } from "@/components/admin/ui/fields";
import { useStudioToast } from "@/components/admin/studio-shell";
import { contentSummary, overrideNotice, receiverText, type Delivery, type SiteProfileRow, type SiteState } from "@/lib/site-admin";
import { studioRequest } from "@/lib/studio-client";

/**
 * Phase R11 part 2: Settings › Site. The site's address (read only: it belongs to the hosting), which profile the
 * site shows (primary) with a guarded delete for the others, and where new contact messages are emailed.
 */
export function SitePanel() {
  useDocumentTitle("Site settings");
  const toast = useStudioToast();
  const [state, setState] = useState<SiteState | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<SiteProfileRow | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await studioRequest<SiteState>("/api/studio/site");
      setState(data); setEmail(data.delivery.notification_email); setLoadError("");
    } catch { setLoadError("Site settings could not be loaded. Check the connection and reload the page."); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once from the server
  useEffect(() => { void load(); }, [load]);

  async function makePrimary(row: SiteProfileRow) {
    setBusy(`primary-${row.id}`); setError("");
    try {
      const data = await studioRequest<{ profiles: SiteProfileRow[] }>(`/api/studio/site/profiles/${row.id}/primary`, "POST", { expected_revision: row.revision });
      setState((current) => current && { ...current, profiles: data.profiles });
      toast(`${row.display_name} is now the primary profile. The Studio and your site use it.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The primary profile could not be changed."); }
    finally { setBusy(null); }
  }

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (!deleting) return;
    setBusy(`delete-${deleting.id}`); setDeleteError("");
    try {
      const data = await studioRequest<{ profiles: SiteProfileRow[]; items_removed: number }>(`/api/studio/site/profiles/${deleting.id}`, "DELETE",
        { expected_revision: deleting.revision, confirm_slug: confirmText.trim() });
      setState((current) => current && { ...current, profiles: data.profiles });
      toast(`${deleting.display_name} was deleted, with ${data.items_removed} item${data.items_removed === 1 ? "" : "s"}.`);
      setDeleting(null); setConfirmText("");
    } catch (reason) { setDeleteError(reason instanceof Error ? reason.message : "The profile could not be deleted."); }
    finally { setBusy(null); }
  }

  async function saveEmail(event: FormEvent) {
    event.preventDefault();
    setBusy("email"); setEmailError("");
    try {
      const data = await studioRequest<{ delivery: Delivery }>("/api/studio/site", "PATCH", { notification_email: email.trim() });
      setState((current) => current && { ...current, delivery: data.delivery });
      toast(email.trim() ? "New messages will be emailed to this address." : "Saved. New messages use the address from your hosting settings.");
    } catch (reason) { setEmailError(reason instanceof Error ? reason.message : "The address could not be saved."); }
    finally { setBusy(null); }
  }

  if (loadError) return <p role="alert" className="ds-card">{loadError}</p>;
  if (!state) return <p role="status" className="ds-muted">Loading site settings…</p>;
  const notice = overrideNotice(state);
  const others = state.profiles.filter((row) => !row.is_primary);

  return <div className="grid gap-8">
    <header>
      <h2 className="text-2xl font-semibold">Site</h2>
      <p className="ds-muted mt-1">Your site&apos;s address, which profile it shows, and where new messages go.</p>
    </header>

    <section className="ds-card grid gap-3" aria-labelledby="site-address-heading">
      <h3 id="site-address-heading" className="flex items-center gap-2 text-xl font-semibold"><Globe size={18} aria-hidden="true" />Address</h3>
      {state.site_url ? <p><a className="ds-link font-medium" href={state.site_url} target="_blank" rel="noreferrer">{state.site_url.replace(/^https?:\/\//, "")}</a></p>
        : <p className="font-medium">Not set yet.</p>}
      <p className="ds-muted text-sm">The address is set where your site is hosted (the NEXT_PUBLIC_SITE_URL setting), not here: a new domain also needs changes at your domain registrar and your host, and the site has to be rebuilt for links and search engines to use it.</p>
    </section>

    <section className="ds-card grid gap-4" aria-labelledby="site-profiles-heading">
      <div>
        <h3 id="site-profiles-heading" className="flex items-center gap-2 text-xl font-semibold"><Users size={18} aria-hidden="true" />Profiles</h3>
        <p className="ds-muted mt-1 text-sm">Your site shows the <strong>primary</strong> profile, and every Studio screen edits it. Other profiles are usually old tests: you can delete them.</p>
      </div>
      {notice && <p role={notice.tone === "warn" ? "alert" : undefined} className={notice.tone === "warn" ? "site-notice site-notice-warn" : "site-notice"}>
        {notice.tone === "warn" ? <TriangleAlert size={16} aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
        <span>{notice.text}{notice.target && !notice.target.is_primary && notice.target.live && <> <button type="button" className="ds-link" disabled={busy !== null}
          onClick={() => void makePrimary(notice.target!)}>Make {notice.target.display_name} primary</button></>}</span>
      </p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <ul className="grid gap-2">{state.profiles.map((row) => <li key={row.id} className="site-profile" data-primary={row.is_primary || undefined}>
        <div className="grid gap-1">
          <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{row.display_name}</span>
            <span className="ds-muted text-sm">/{row.slug}</span>
            {row.is_primary && <span className="site-primary">Primary</span>}
            <StatusChip status={row.status} /></p>
          <p className="ds-muted text-sm">{contentSummary(row)}</p>
        </div>
        {!row.is_primary && <div className="flex flex-wrap gap-3">
          {row.live ? <BusyButton className="ds-link text-sm" busy={busy === `primary-${row.id}`} busyText="Changing…" disabled={busy !== null}
            onClick={() => void makePrimary(row)}>Make primary<span className="sr-only"> {row.display_name}</span></BusyButton>
            : <span className="ds-muted text-sm">Publish it to make it primary</span>}
          <button type="button" className="ds-link text-sm text-danger" disabled={busy !== null}
            onClick={() => { setDeleting(row); setConfirmText(""); setDeleteError(""); }}>Delete<span className="sr-only"> {row.display_name}</span></button>
        </div>}
      </li>)}</ul>
      {others.length === 0 && <p className="ds-muted text-sm">There are no other profiles.</p>}
    </section>

    <section className="ds-card grid gap-4" aria-labelledby="site-email-heading">
      <h3 id="site-email-heading" className="flex items-center gap-2 text-xl font-semibold"><Mail size={18} aria-hidden="true" />New messages</h3>
      <ul className="grid gap-1 text-sm">
        <li className="flex items-center gap-2">{state.delivery.sending_configured
          ? <><CheckCircle2 size={16} className="text-success" aria-hidden="true" />Email sending is set up{state.delivery.sender ? <> (sent from {state.delivery.sender})</> : null}.</>
          : <><TriangleAlert size={16} aria-hidden="true" />Email sending is not set up in your hosting settings, so messages are only kept in your Inbox.</>}</li>
        <li>{receiverText(state.delivery)}</li>
      </ul>
      {state.delivery.has_settings ? <form className="grid max-w-xl gap-3" onSubmit={(event) => void saveEmail(event)}>
        <TextField label="Send new messages to" type="email" autoComplete="email" maxLength={254} value={email} error={emailError}
          hint={state.delivery.environment_receiver ? `Leave empty to use ${state.delivery.environment_receiver} from your hosting settings.` : "Only you see this address."}
          onChange={(event) => setEmail(event.target.value)} />
        <BusyButton type="submit" className="ds-button ds-button-primary justify-self-start" busy={busy === "email"} busyText="Saving…">Save address</BusyButton>
      </form> : <p className="ds-muted text-sm">Set up your contact details first (Profile › Contact &amp; Display).</p>}
    </section>

    <FormDialog open={deleting !== null} title={deleting ? `Delete ${deleting.display_name}?` : "Delete profile"} error={deleteError} onRequestClose={() => setDeleting(null)}>
      {deleting && <form className="grid gap-4" onSubmit={(event) => void remove(event)}>
        <p>This deletes the profile and everything in it ({contentSummary(deleting).toLowerCase()}). Images stay in your media library. <strong>This cannot be undone.</strong></p>
        <TextField label={`Type “${deleting.slug}” to confirm`} value={confirmText} autoComplete="off" onChange={(event) => setConfirmText(event.target.value)} />
        <div className="flex flex-wrap gap-3">
          <BusyButton type="submit" className="ds-button studio-danger-button" busy={busy === `delete-${deleting.id}`} busyText="Deleting…" disabled={confirmText.trim() !== deleting.slug}>
            Delete profile</BusyButton>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setDeleting(null)}>Cancel</button>
        </div>
      </form>}
    </FormDialog>
  </div>;
}
