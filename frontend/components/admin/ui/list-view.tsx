"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { BusyButton } from "./busy-button";

export type ListItem = { id: number; title: string; status: string; publishAt?: string | null; updated: string };
export type BulkAction = { label: string; destructive?: boolean; run: (ids: number[]) => void | Promise<void> };
export type ListEmpty = { title: string; body: string; actionLabel: string; actionHref: string };

const PAGE_SIZE = 20;
type Sort = "updated" | "title";

/** A calm list: search, status filter, sort, pagination, row links, bulk actions, and a friendly empty state. */
export function ListView({ items, rowHref, bulkActions = [], empty, renderMeta, label }: {
  items: ListItem[];
  rowHref: (item: ListItem) => string;
  bulkActions?: BulkAction[];
  empty: ListEmpty;
  renderMeta?: (item: ListItem) => ReactNode;
  label: string;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  async function runBulk(action: BulkAction) {
    setRunning(action.label);
    try { await action.run(selected); setSelected([]); }
    finally { setRunning(null); }
  }
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = items.filter((item) => (!status || item.status === status) && (!needle || item.title.toLowerCase().includes(needle)));
    return rows.sort((a, b) => (sort === "title" ? a.title.localeCompare(b.title) : b.updated.localeCompare(a.updated)));
  }, [items, query, status, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const allVisibleSelected = visible.length > 0 && visible.every((item) => selected.includes(item.id));

  if (items.length === 0) {
    return <section className="ds-card grid gap-3 text-center">
      <h2 className="text-xl font-semibold">{empty.title}</h2>
      <p className="ds-muted">{empty.body}</p>
      <div><Link className="ds-button ds-button-primary" href={empty.actionHref}>{empty.actionLabel}</Link></div>
    </section>;
  }
  function toggle(id: number) {
    setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  }
  return <section aria-label={label} className="grid gap-4">
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">Search<input type="search" className="ds-input" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label>
      <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
        {[["", "All"], ["draft", "Draft"], ["published", "Published"], ["archived", "Archived"]].map(([value, text]) =>
          <button key={value} type="button" aria-pressed={status === value} className={`ds-button studio-small-button ${status === value ? "ds-button-primary" : "ds-button-secondary"}`}
            onClick={() => { setStatus(value); setPage(1); }}>{text}</button>)}
      </div>
      <label className="grid gap-1 text-sm">Sort<select className="ds-input" value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
        <option value="updated">Recently edited</option><option value="title">Title</option></select></label>
    </div>
    {bulkActions.length > 0 && selected.length > 0 && <div role="group" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2">
      <span className="text-sm">{selected.length} selected</span>
      {bulkActions.map((action) => <BusyButton key={action.label} className={action.destructive ? "ds-button studio-danger-button" : "ds-button ds-button-secondary"}
        busy={running === action.label} busyText={`${action.label}…`} disabled={running !== null}
        onClick={() => void runBulk(action)}>{action.label}</BusyButton>)}
    </div>}
    {filtered.length === 0 ? <p className="ds-muted">No items match these filters.</p> : <table className="w-full text-left text-sm">
      <thead><tr>
        {bulkActions.length > 0 && <th scope="col" className="w-10"><input type="checkbox" aria-label="Select all on this page" checked={allVisibleSelected}
          onChange={(event) => setSelected(event.target.checked ? [...new Set([...selected, ...visible.map((item) => item.id)])] : selected.filter((id) => !visible.some((item) => item.id === id)))} /></th>}
        <th scope="col">Title</th><th scope="col">Status</th><th scope="col">Edited</th><th scope="col"><span className="sr-only">Actions</span></th>
      </tr></thead>
      <tbody>{visible.map((item) => <tr key={item.id} className="border-t">
        {bulkActions.length > 0 && <td><input type="checkbox" aria-label={`Select ${item.title}`} checked={selected.includes(item.id)} onChange={() => toggle(item.id)} /></td>}
        <td className="py-3"><Link className="ds-link font-medium" href={rowHref(item)}>{item.title || "Untitled"}</Link>{renderMeta && <div className="ds-muted text-xs">{renderMeta(item)}</div>}</td>
        <td>{item.status}</td>
        <td className="ds-muted">{item.updated.slice(0, 10)}</td>
        <td className="text-right"><Link className="ds-button ds-button-secondary studio-small-button" href={rowHref(item)}>Edit<span className="sr-only"> {item.title || "Untitled"}</span></Link></td>
      </tr>)}</tbody>
    </table>}
    {pages > 1 && <nav aria-label="Pagination" className="flex items-center gap-3 text-sm">
      <button type="button" className="ds-button ds-button-secondary" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</button>
      <span>Page {current} of {pages}</span>
      <button type="button" className="ds-button ds-button-secondary" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</button>
    </nav>}
  </section>;
}
