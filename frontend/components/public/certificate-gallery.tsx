"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatPartial, safeExternalUrl, safeMediaUrl, type PublicCredential } from "@/lib/career";

export function CertificateGallery({ credentials }: { credentials: PublicCredential[] }) {
  const [query, setQuery] = useState("");
  const [issuer, setIssuer] = useState("");
  const [skill, setSkill] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [year, setYear] = useState("");
  const [active, setActive] = useState<PublicCredential | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);

  const issuers = useMemo(() => [...new Set(credentials.map((item) => item.issuer ?? "").filter(Boolean))].sort(), [credentials]);
  const skills = useMemo(() => [...new Set(credentials.flatMap((item) => item.skills.map((entry) => entry.name)))].sort(), [credentials]);
  const years = useMemo(() => [...new Set(credentials.map((item) => item.issued_year).filter((value): value is number => typeof value === "number"))].sort((a, b) => b - a), [credentials]);
  const visible = useMemo(() => credentials.filter((item) => {
    const text = `${item.title} ${item.issuer ?? ""} ${item.description}`.toLowerCase();
    if (query && !text.includes(query.toLowerCase().trim())) return false;
    if (issuer && item.issuer !== issuer) return false;
    if (skill && !item.skills.some((entry) => entry.name === skill)) return false;
    if (verifiedOnly && item.verification_status !== "verified") return false;
    if (year && String(item.issued_year) !== year) return false;
    return true;
  }), [credentials, issuer, query, skill, verifiedOnly, year]);

  function open(item: PublicCredential, event: React.MouseEvent<HTMLButtonElement>) {
    trigger.current = event.currentTarget;
    setActive(item);
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
    trigger.current?.focus();
  }
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const restore = () => trigger.current?.focus();
    element.addEventListener("close", restore);
    return () => element.removeEventListener("close", restore);
  }, []);
  const activeUrl = active ? safeMediaUrl(active.media?.url) : null;

  return <>
    <div className="certificate-filters ds-card" role="search">
      <label className="ds-label">Search certificates<input className="ds-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Title, issuer or description" /></label>
      <label className="ds-label">Issuer<select className="ds-input" value={issuer} onChange={(event) => setIssuer(event.target.value)}><option value="">All issuers</option>{issuers.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      <label className="ds-label">Skill<select className="ds-input" value={skill} onChange={(event) => setSkill(event.target.value)}><option value="">All skills</option>{skills.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      {years.length > 0 && <label className="ds-label">Year issued<select className="ds-input" value={year} onChange={(event) => setYear(event.target.value)}><option value="">All years</option>{years.map((value) => <option key={value} value={String(value)}>{value}</option>)}</select></label>}
      <label className="certificate-check"><input type="checkbox" checked={verifiedOnly} onChange={(event) => setVerifiedOnly(event.target.checked)} />Verified only</label>
    </div>
    <p aria-live="polite" className="ds-muted mt-4 text-sm">{visible.length} of {credentials.length} certificates shown</p>
    {!visible.length ? <p className="ds-muted mt-6">No certificates match these filters.</p> : <ul className="certificate-grid mt-6">
      {visible.map((item) => {
        const url = safeMediaUrl(item.media?.url);
        return <li key={item.slug} className="ds-card certificate-card">
          {url && item.media ? <Image sizes={"(min-width: 768px) 240px, 50vw"} src={url} alt={item.media.alt} width={Math.min(item.media.width, 600)} height={Math.min(item.media.height, 400)} className="certificate-thumb" /> : <div className="certificate-placeholder" aria-hidden="true">Certificate</div>}
          <h2 className="mt-4 text-xl font-semibold">{item.title}</h2>
          <p className="ds-muted text-sm">{item.issuer ?? "Issuer not published"}{formatPartial(item, "issued") ? ` · ${formatPartial(item, "issued")}` : ""}</p>
          {item.skills.length > 0 && <ul className="certificate-tags">{item.skills.map((entry) => <li key={entry.slug}>{entry.name}</li>)}</ul>}
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button type="button" className="ds-link" onClick={(event) => open(item, event)}>View certificate<span className="sr-only"> for {item.title}</span></button>
            {item.verification_status === "verified" && item.verified_url && safeExternalUrl(item.verified_url) && <a className="ds-link" href={safeExternalUrl(item.verified_url) ?? "#"} target="_blank" rel="noopener noreferrer">Verify<span className="sr-only"> {item.title} (opens in a new tab)</span></a>}
          </div>
        </li>;
      })}
    </ul>}
    <dialog ref={dialog} className="certificate-dialog" aria-labelledby="certificate-title" onCancel={(event) => { event.preventDefault(); close(); }}>
      {active && <div className="certificate-dialog-inner">
        <div className="flex items-start justify-between gap-4">
          <div><h2 id="certificate-title" className="text-2xl font-semibold">{active.title}</h2><p className="ds-muted text-sm">{active.issuer ?? "Issuer not published"}</p></div>
          <button type="button" className="ds-button ds-button-secondary" onClick={close} autoFocus aria-label="Close certificate viewer">Close</button>
        </div>
        {activeUrl && active.media ? <div className="certificate-stage"><Image sizes={"(min-width: 768px) 240px, 50vw"} src={activeUrl} alt={active.media.alt} width={active.media.width} height={active.media.height} className="certificate-large" /></div> : <p className="ds-muted mt-6">No certificate image has been published.</p>}
        {active.media?.caption && <p className="ds-muted mt-4">{active.media.caption}</p>}
        {active.media?.credit && <p className="ds-muted text-sm">Credit: {active.media.credit}</p>}
        {active.description && <p className="ds-prose mt-4 whitespace-pre-wrap">{active.description}</p>}
        {active.verified_url && safeExternalUrl(active.verified_url) && <a className="ds-link mt-4 inline-block" href={safeExternalUrl(active.verified_url) ?? "#"} target="_blank" rel="noopener noreferrer">Open verification record<span className="sr-only"> (opens in a new tab)</span></a>}
      </div>}
    </dialog>
  </>;
}
