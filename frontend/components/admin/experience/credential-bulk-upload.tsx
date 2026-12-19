"use client";

import Image from "next/image";
import { useEffect, useId, useState } from "react";
import { Upload } from "lucide-react";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { DropZone, acceptFiles } from "@/components/admin/photos/upload-parts";
import { useStudioToast } from "@/components/admin/studio-shell";
import { textFromFileName, uploadImage } from "@/lib/image-upload";
import { slugify, uniqueSlug } from "@/lib/slug";
import { StudioError, describeFieldErrors, studioRequest } from "@/lib/studio-client";

type Org = { id: number; name: string };
export type CertificateRow = { key: string; file: File; title: string; issuer: string; year: string; error?: string };

/** A row for each dropped certificate image; the name comes from the file name. */
export function rowsFromFiles(files: File[], now = Date.now()): CertificateRow[] {
  return files.map((file, index) => ({ key: `${now}-${index}-${file.name}`, file, title: textFromFileName(file.name), issuer: "", year: "" }));
}

/** Problems with a row before anything is sent, or "" when it is ready. */
export function rowProblem(row: CertificateRow, thisYear = new Date().getFullYear()): string {
  if (!row.title.trim()) return "Enter the credential's name.";
  if (row.year.trim() && !(/^\d{4}$/.test(row.year.trim()) && Number(row.year) >= 1950 && Number(row.year) <= thisYear + 1)) return `Enter a year between 1950 and ${thisYear + 1}, or leave it empty.`;
  return "";
}

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is an external resource tied to this effect
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return url ? <Image src={url} alt="" width={96} height={72} unoptimized className="cert-thumb" /> : <span className="cert-thumb" aria-hidden="true" />;
}

/**
 * Phase R9 part 3: several certificates at once (Experience › Credentials). Drop the images, fill in the name, issuer
 * and year in a table, and each becomes a private draft credential with its image attached. Rows that fail stay in
 * the table with the reason; the others are created.
 */
export function CredentialBulkUpload({ profile, orgs, existingSlugs, resolveIssuer, onDone }: {
  profile: number; orgs: Org[]; existingSlugs: string[];
  resolveIssuer: (name: string) => Promise<number | null>;
  onDone: () => Promise<void>;
}) {
  const toast = useStudioToast();
  const listId = useId();
  const [rows, setRows] = useState<CertificateRow[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");

  function add(files: File[]) {
    const { accepted, rejected: bad } = acceptFiles(files);
    setRejected(bad);
    setRows((current) => [...current, ...rowsFromFiles(accepted)]);
  }
  const patch = (key: string, change: Partial<CertificateRow>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change, error: undefined } : row)));

  async function createAll() {
    const checked = rows.map((row) => ({ ...row, error: rowProblem(row) || undefined }));
    if (checked.some((row) => row.error)) { setRows(checked); return; }
    setBusy(true);
    const taken = [...existingSlugs];
    let made = 0;
    for (const [index, row] of rows.entries()) {
      setProgress(`Creating ${index + 1} of ${rows.length}…`);
      try {
        const title = row.title.trim();
        const asset = await uploadImage(row.file, { alt: `Certificate: ${title}`.slice(0, 250) });
        const organization = await resolveIssuer(row.issuer);
        const slug = uniqueSlug(slugify(title).slice(0, 110) || "credential", taken);
        taken.push(slug);
        const year = row.year.trim() ? Number(row.year) : null;
        await studioRequest("/api/studio/career-credentials", "POST", {
          profile, title, slug, organization, issuer_name: "", verification_status: "unverified", verified_url: "", status: "draft",
          issued_precision: year ? "year" : "", issued_year: year, issued_month: null, issued_day: null, media_asset_id: asset.id,
        });
        made += 1;
        setRows((current) => current.filter((item) => item.key !== row.key));
      } catch (reason) {
        const message = reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields) : reason instanceof Error ? reason.message : "This certificate could not be created.";
        setRows((current) => current.map((item) => (item.key === row.key ? { ...item, error: message } : item)));
      }
    }
    setProgress(""); setBusy(false);
    if (made) { toast(`${made} credential${made === 1 ? "" : "s"} created as private draft${made === 1 ? "" : "s"}.`); await onDone(); }
  }

  return <section className="ds-card grid gap-4" aria-labelledby="cert-bulk-heading">
    <div>
      <h2 id="cert-bulk-heading" className="flex items-center gap-2 text-xl font-semibold"><Upload size={18} aria-hidden="true" />Add several certificates</h2>
      <p className="ds-muted text-sm">Drop the certificate images, then fill in the details. Each one becomes a private draft with its image; check and publish them one by one.</p>
    </div>
    <DropZone onFiles={add} disabled={busy} title="Drop certificate images here" />
    {rejected.length > 0 && <ul role="alert" className="text-sm text-danger">{rejected.map((item) => <li key={item}>{item}</li>)}</ul>}
    {rows.length > 0 && <>
      <datalist id={listId}>{orgs.map((org) => <option key={org.id} value={org.name} />)}</datalist>
      <div className="cert-table-wrap">
        <table className="cert-table">
          <caption className="sr-only">Certificates to create</caption>
          <thead><tr><th scope="col">Image</th><th scope="col">Credential name</th><th scope="col">Issuer</th><th scope="col">Year issued</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>{rows.map((row, index) => <tr key={row.key} data-error={row.error ? true : undefined}>
            <td><Thumb file={row.file} /><span className="ds-muted block max-w-28 truncate text-xs">{row.file.name}</span></td>
            <td><input className="ds-input" aria-label={`Credential name for certificate ${index + 1}`} value={row.title} maxLength={200} disabled={busy}
              aria-invalid={row.error ? true : undefined} aria-describedby={row.error ? `${row.key}-error` : undefined} onChange={(event) => patch(row.key, { title: event.target.value })} />
              {row.error && <p id={`${row.key}-error`} role="alert" className="mt-1 text-xs text-danger">{row.error}</p>}</td>
            <td><input className="ds-input" list={listId} aria-label={`Issuer for certificate ${index + 1}`} value={row.issuer} maxLength={200} disabled={busy}
              placeholder="Pick or type" onChange={(event) => patch(row.key, { issuer: event.target.value })} /></td>
            <td><input className="ds-input cert-year" inputMode="numeric" aria-label={`Year issued for certificate ${index + 1}`} value={row.year} maxLength={4} disabled={busy}
              onChange={(event) => patch(row.key, { year: event.target.value.replace(/\D/g, "") })} /></td>
            <td><button type="button" className="ds-link text-sm" disabled={busy} onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>
              Remove<span className="sr-only"> certificate {index + 1}</span></button></td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <BusyButton className="ds-button ds-button-primary" busy={busy} busyText={progress || "Creating…"} onClick={() => void createAll()}>
          Create {rows.length} draft{rows.length === 1 ? "" : "s"}</BusyButton>
        <button type="button" className="ds-button ds-button-secondary" disabled={busy} onClick={() => { setRows([]); setRejected([]); }}>Clear</button>
        {progress && <span role="status" className="ds-muted text-sm">{progress}</span>}
      </div>
    </>}
  </section>;
}
