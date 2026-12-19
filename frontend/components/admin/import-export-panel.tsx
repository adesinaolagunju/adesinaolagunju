"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Download, FileUp } from "lucide-react";
import { useDocumentTitle } from "@/components/shared/use-document-title";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { useStudioToast } from "@/components/admin/studio-shell";
import { StudioError, studioRequest } from "@/lib/studio-client";
import {
  IMPORT_ACCEPT, KIND_LABELS, KIND_ORDER, exportHref, fileProblem, groupItems, initialSelection, previewImport, previewSummary, resultSummary,
  type ImportItem, type ImportPreview, type ImportResult,
} from "@/lib/portability";

const STATE_LABEL: Record<ImportItem["state"], string> = { new: "New", duplicate: "Already there", problem: "Can't import" };

/**
 * Phase R11 part 1: Settings › Import & export. Import reads a JSON Resume file or a LinkedIn data export, shows every
 * item found with a tick box (new ones ticked), and creates the ticked ones as private drafts. Export downloads
 * everything as one JSON file, or the public résumé as JSON Resume.
 */
export function ImportExportPanel() {
  useDocumentTitle("Import & export");
  const toast = useStudioToast();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [messages, setMessages] = useState(false);

  useEffect(() => {
    studioRequest<{ results: { id: number }[] }>("/api/studio/profiles")
      .then((data) => { if (data.results[0]) setProfile(data.results[0].id); else setLoadError("Create your profile first (Studio › Profile)."); })
      .catch(() => setLoadError("Your profile could not be loaded. Check the connection and reload the page."));
  }, []);

  async function read(next: File) {
    setResult(null); setPreview(null); setError(""); setFile(next);
    const problem = fileProblem(next);
    if (problem) { setError(problem); return; }
    if (!profile) return;
    setReading(true);
    try {
      const found = await previewImport(next, profile);
      setPreview(found);
      setChosen(initialSelection(found.items));
      if (!found.items.length) setError("Nothing to import was found in this file.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The file could not be read.");
    } finally { setReading(false); }
  }

  async function apply() {
    if (!preview || !profile) return;
    const items = preview.items.filter((item) => chosen.has(item.key)).map((item) => ({ kind: item.kind, data: item.data }));
    if (!items.length) { setError("Tick at least one item to import."); return; }
    setImporting(true); setError("");
    try {
      const done = await studioRequest<ImportResult>("/api/studio/import/apply", "POST", { profile, items });
      setResult(done); setPreview(null); setFile(null);
      if (input.current) input.current.value = "";
      toast(resultSummary(done));
    } catch (reason) {
      setError(reason instanceof StudioError || reason instanceof Error ? reason.message : "The import failed. Nothing was saved.");
    } finally { setImporting(false); }
  }

  const toggle = (key: string, on: boolean) => setChosen((current) => { const next = new Set(current); if (on) next.add(key); else next.delete(key); return next; });
  const groups = preview ? groupItems(preview.items) : [];

  return <div className="grid gap-8">
    <header>
      <h2 className="text-2xl font-semibold">Import &amp; export</h2>
      <p className="ds-muted mt-1">Bring in your résumé from another place, or take a copy of everything with you.</p>
    </header>
    {loadError && <p role="alert" className="ds-card">{loadError}</p>}

    <section className="ds-card grid gap-4" aria-labelledby="import-heading">
      <div>
        <h3 id="import-heading" className="flex items-center gap-2 text-xl font-semibold"><FileUp size={18} aria-hidden="true" />Import your résumé</h3>
        <p className="ds-muted mt-1 text-sm">Jobs, education, skills, credentials, awards and languages. Everything comes in as a <strong>private draft</strong>: nothing appears on your site until you publish it.</p>
      </div>
      <details className="port-help">
        <summary>Which files work?</summary>
        <ul className="mt-2 grid gap-1 text-sm">
          <li><strong>LinkedIn:</strong> on LinkedIn, open Settings › Data privacy › Get a copy of your data. When the email arrives, download the ZIP and choose it here (or one of its files, such as Positions.csv).</li>
          <li><strong>JSON Resume:</strong> a <code>resume.json</code> file from jsonresume.org or a tool that exports to it.</li>
        </ul>
        <p className="ds-muted mt-2 text-sm">The file is read on your server and is not kept. Photos and posts are not imported.</p>
      </details>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={inputId} className="ds-label sr-only">File to import</label>
        <input ref={input} id={inputId} type="file" accept={IMPORT_ACCEPT} disabled={!profile || reading || importing} className="port-file"
          onChange={(event) => { const next = event.target.files?.[0]; if (next) void read(next); }} />
        {reading && <span role="status" className="ds-muted text-sm">Reading {file?.name}…</span>}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {preview && preview.items.length > 0 && <div className="grid gap-4">
        <p role="status" className="text-sm"><strong>{preview.source}:</strong> {previewSummary(preview.items)} New items are ticked; tick an item that is already there to add it again.</p>
        {groups.map((group) => {
          const importable = group.items.filter((item) => item.state !== "problem");
          const allOn = importable.length > 0 && importable.every((item) => chosen.has(item.key));
          return <fieldset key={group.kind} className="port-group">
            <legend className="port-legend">{KIND_LABELS[group.kind].plural} <span className="ds-muted text-sm font-normal">({group.items.length})</span></legend>
            {importable.length > 1 && <button type="button" className="ds-link justify-self-start text-sm" onClick={() => setChosen((current) => {
              const next = new Set(current);
              for (const item of importable) { if (allOn) next.delete(item.key); else next.add(item.key); }
              return next;
            })}>{allOn ? "Untick all" : "Tick all"}<span className="sr-only"> {KIND_LABELS[group.kind].plural.toLowerCase()}</span></button>}
            <ul className="grid gap-1">{group.items.map((item) => <li key={item.key} className="port-row" data-state={item.state}>
              <input type="checkbox" id={`port-${item.key}`} checked={chosen.has(item.key)} disabled={item.state === "problem" || importing}
                onChange={(event) => toggle(item.key, event.target.checked)} aria-describedby={`port-${item.key}-detail`} />
              <label htmlFor={`port-${item.key}`} className="port-row-text">
                <span className="font-medium">{item.title}</span>
                <span id={`port-${item.key}-detail`} className="ds-muted block text-sm">{item.detail}{item.note ? ` · ${item.note}` : ""}</span>
              </label>
              <span className="port-state">{STATE_LABEL[item.state]}</span>
            </li>)}</ul>
          </fieldset>;
        })}
        <div className="flex flex-wrap items-center gap-3">
          <BusyButton className="ds-button ds-button-primary" busy={importing} busyText="Importing…" onClick={() => void apply()} disabled={!chosen.size}>
            Import {chosen.size} as draft{chosen.size === 1 ? "" : "s"}</BusyButton>
          <button type="button" className="ds-button ds-button-secondary" disabled={importing} onClick={() => {
            setPreview(null); setFile(null); setError(""); if (input.current) input.current.value = "";
          }}>Cancel</button>
        </div>
      </div>}

      {result && <div role="status" className="port-result">
        <p className="font-medium">{resultSummary(result)}</p>
        <p className="text-sm">Check each one, then publish it. Look at:</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">{KIND_ORDER.filter((kind) => result.created[kind]).map((kind) =>
          <li key={kind}><Link className="ds-link" href={KIND_LABELS[kind].href}>{KIND_LABELS[kind].plural}</Link></li>)}</ul>
        {(result.created.award > 0 || result.created.language > 0) &&
          <p className="ds-muted text-sm">Awards and languages also need their switch turned on in <Link className="ds-link" href="/admin/features">Features</Link> to show on your site.</p>}
      </div>}
    </section>

    <section className="ds-card grid gap-4" aria-labelledby="export-heading">
      <div>
        <h3 id="export-heading" className="flex items-center gap-2 text-xl font-semibold"><Download size={18} aria-hidden="true" />Export</h3>
        <p className="ds-muted mt-1 text-sm">Your content belongs to you. Keep a copy, or move it to another site.</p>
      </div>
      <div className="port-export">
        <div className="grid gap-2">
          <h4 className="font-semibold">Everything</h4>
          <p className="ds-muted text-sm">One JSON file with all your content, drafts and private notes included, and the settings of your site. Images stay where they are; the file lists each one with its address. Sign-in and security data are never included.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={messages} onChange={(event) => setMessages(event.target.checked)} />
            Include inbox messages (they contain your visitors&apos; names and emails)</label>
          {profile && <a className="ds-button ds-button-secondary justify-self-start" href={exportHref(profile, "all", messages)} download>Download everything</a>}
        </div>
        <div className="grid gap-2">
          <h4 className="font-semibold">Résumé (JSON Resume)</h4>
          <p className="ds-muted text-sm">Your public résumé in the open JSON Resume format, which other résumé tools can read. Only what visitors can already see.</p>
          {profile && <a className="ds-button ds-button-secondary justify-self-start" href={exportHref(profile, "resume")} download>Download résumé</a>}
        </div>
      </div>
    </section>
  </div>;
}
