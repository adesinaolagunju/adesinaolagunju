"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ExternalLink, LayoutGrid, MoreHorizontal, Pencil, Plus, Rows3, Search, Star, X } from "lucide-react";
import { StatusChip } from "@/components/admin/status-chip";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { filterAndSort, shortDate, statusCounts, type ListFilter, type ListSort, type ListStatusFilter } from "@/lib/list-view";
import { PUBLICATION_LABEL, type PublicationDisplay } from "@/lib/publication";
import { useStoredChoice } from "@/lib/studio-mode";
import { BusyButton } from "./busy-button";

export type ListItem = {
  id: number; title: string; status: string; publishAt?: string | null; updated: string;
  /** Phase R8: optional extras for the cards view and search. */
  thumbnail?: { url: string; alt: string } | null;
  featured?: boolean;
  /** A short line under the title (topic, category, role …). Searched too. */
  meta?: string;
  /** The public page, when the item is live. */
  viewHref?: string | null;
};
export type BulkAction = { label: string; destructive?: boolean; run: (ids: number[]) => void | Promise<void> };
export type ListEmpty = {
  title: string; body: string; actionLabel: string; actionHref: string;
  /** Phase R8: where the content appears on the site ("Shown on the Work page."). */
  where?: string;
  icon?: ReactNode;
};
export type { ListFilter };

const PAGE_SIZE = 20;
const VIEWS = ["table", "cards"] as const;
type View = (typeof VIEWS)[number];
const STATUSES: PublicationDisplay[] = ["live", "scheduled", "draft", "archived"];

/**
 * The shared Studio list (phase R8): search, status chips with counts, extra filters, sort, Cards or Table (remembered
 * per list in this browser), thumbnails and a featured star, a ⋯ menu per item, bulk actions, pagination, and a
 * friendly empty state. The title link's name is exactly the item's title.
 */
export function ListView({ items, rowHref, bulkActions = [], empty, renderMeta, label, filters = [], defaultView = "table", storageKey }: {
  items: ListItem[];
  rowHref: (item: ListItem) => string;
  bulkActions?: BulkAction[];
  empty: ListEmpty;
  /** Extra content under the title (overrides `item.meta` for display). */
  renderMeta?: (item: ListItem) => ReactNode;
  label: string;
  filters?: ListFilter<ListItem>[];
  defaultView?: View;
  /** Where the view choice is remembered; defaults to the label. */
  storageKey?: string;
}) {
  const [now] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ListStatusFilter>("");
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<ListSort>("updated");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [view, setView] = useStoredChoice<View>(`studio:list-view:${storageKey ?? label}`, defaultView, VIEWS);

  async function runAction(action: BulkAction, ids: number[]) {
    setRunning(action.label);
    try { await action.run(ids); setSelected((current) => current.filter((id) => !ids.includes(id))); }
    finally { setRunning(null); }
  }
  const counts = useMemo(() => statusCounts(items, now), [items, now]);
  const filtered = useMemo(() => filterAndSort(items, { query, status, sort, filters, chosen, now }), [items, query, status, sort, filters, chosen, now]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const allVisibleSelected = visible.length > 0 && visible.every((item) => selected.includes(item.id));
  const filtering = Boolean(query || status || Object.values(chosen).some(Boolean));

  if (items.length === 0) {
    return <section className="studio-empty" aria-label={label}>
      {empty.icon && <div className="studio-empty-icon" aria-hidden="true">{empty.icon}</div>}
      <h2 className="studio-empty-title">{empty.title}</h2>
      <p className="ds-muted">{empty.body}</p>
      {empty.where && <p className="ds-muted text-sm">{empty.where}</p>}
      <div><Link className="ds-button ds-button-primary inline-flex items-center gap-2" href={empty.actionHref}><Plus size={16} aria-hidden="true" />{empty.actionLabel}</Link></div>
    </section>;
  }
  function toggle(id: number) {
    setSelected((list) => (list.includes(id) ? list.filter((value) => value !== id) : [...list, id]));
  }
  function selectVisible(checked: boolean) {
    setSelected(checked ? [...new Set([...selected, ...visible.map((item) => item.id)])] : selected.filter((id) => !visible.some((item) => item.id === id)));
  }
  function clearFilters() { setQuery(""); setStatus(""); setChosen({}); setPage(1); }

  const meta = (item: ListItem) => renderMeta ? renderMeta(item) : item.meta;
  const titleOf = (item: ListItem) => item.title || "Untitled";
  const rowMenu = (item: ListItem) => <Menu label={`Actions for ${titleOf(item)}`}
    trigger={<button type="button" className="studio-row-menu" aria-label={`More actions for ${titleOf(item)}`} disabled={running !== null}><MoreHorizontal size={18} aria-hidden="true" /></button>}>
    <MenuItem icon={<Pencil size={16} />} href={rowHref(item)}>Edit</MenuItem>
    {item.viewHref && <MenuItem icon={<ExternalLink size={16} />} href={item.viewHref} external>View on site</MenuItem>}
    {bulkActions.length > 0 && <MenuSeparator />}
    {bulkActions.map((action) => <MenuItem key={action.label} destructive={action.destructive} onSelect={() => void runAction(action, [item.id])}>{action.label}</MenuItem>)}
  </Menu>;
  const star = (item: ListItem) => item.featured ? <Star size={14} className="studio-star" aria-label="Featured" role="img" /> : null;
  const checkbox = (item: ListItem) => bulkActions.length > 0
    ? <input type="checkbox" className="studio-check" aria-label={`Select ${titleOf(item)}`} checked={selected.includes(item.id)} onChange={() => toggle(item.id)} /> : null;

  return <section aria-label={label} className="studio-list">
    <div className="studio-list-toolbar">
      <label className="studio-list-search"><span className="sr-only">Search</span>
        <Search size={16} aria-hidden="true" />
        <input type="search" placeholder={`Search ${label.toLowerCase()}`} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
      </label>
      {filters.map((filter) => <label key={filter.id} className="studio-list-select"><span className="sr-only">{filter.label}</span>
        <select className="ds-input" value={chosen[filter.id] ?? ""} onChange={(event) => { setChosen({ ...chosen, [filter.id]: event.target.value }); setPage(1); }}>
          <option value="">{`${filter.label}: any`}</option>
          {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select></label>)}
      <label className="studio-list-select"><span className="sr-only">Sort</span>
        <select className="ds-input" value={sort} onChange={(event) => setSort(event.target.value as ListSort)}>
          <option value="updated">Sort: recently edited</option><option value="title">Sort: title A–Z</option><option value="status">Sort: status</option>
        </select></label>
      <div role="group" aria-label="View" className="studio-view-toggle">
        <button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}><LayoutGrid size={16} aria-hidden="true" /><span>Cards</span></button>
        <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}><Rows3 size={16} aria-hidden="true" /><span>Table</span></button>
      </div>
    </div>
    <div role="group" aria-label="Status" className="studio-status-chips">
      <button type="button" aria-pressed={status === ""} onClick={() => { setStatus(""); setPage(1); }}>All <span className="studio-chip-count">{items.length}</span></button>
      {STATUSES.filter((value) => counts[value] > 0 || status === value).map((value) => <button key={value} type="button" aria-pressed={status === value}
        onClick={() => { setStatus(value); setPage(1); }}>{PUBLICATION_LABEL[value]} <span className="studio-chip-count">{counts[value]}</span></button>)}
    </div>
    <p className="sr-only" role="status">{filtering ? `${filtered.length} of ${items.length} shown` : ""}</p>

    {bulkActions.length > 0 && <div className="studio-bulk-bar" data-active={selected.length > 0 || undefined}>
      <label className="studio-bulk-all"><input type="checkbox" className="studio-check" aria-label="Select all on this page" checked={allVisibleSelected} onChange={(event) => selectVisible(event.target.checked)} />
        <span aria-hidden="true">{selected.length > 0 ? `${selected.length} selected` : "Select all"}</span></label>
      {selected.length > 0 && <div role="group" aria-label="Bulk actions" className="studio-bulk-actions">
        {bulkActions.map((action) => <BusyButton key={action.label} className={action.destructive ? "ds-button studio-danger-button studio-small-button" : "ds-button ds-button-secondary studio-small-button"}
          busy={running === action.label} busyText={`${action.label}…`} disabled={running !== null}
          onClick={() => void runAction(action, selected)}>{action.label}</BusyButton>)}
        <button type="button" className="studio-bulk-clear" onClick={() => setSelected([])}><X size={14} aria-hidden="true" />Clear selection</button>
      </div>}
    </div>}

    {filtered.length === 0 ? <div className="studio-list-none"><p>No items match these filters.</p>
      <button type="button" className="ds-button ds-button-secondary studio-small-button" onClick={clearFilters}>Clear filters</button></div>
      : view === "cards" ? <ul className="studio-cards">{visible.map((item) => <li key={item.id} className="studio-card" data-selected={selected.includes(item.id) || undefined}>
        <div className="studio-card-media">
          {item.thumbnail ? <Image src={item.thumbnail.url} alt="" fill sizes="(min-width: 1280px) 20vw, (min-width: 640px) 40vw, 90vw" style={{ objectFit: "cover" }} />
            : <span className="studio-card-placeholder" aria-hidden="true">{titleOf(item).charAt(0).toUpperCase()}</span>}
          {checkbox(item) && <span className="studio-card-check">{checkbox(item)}</span>}
        </div>
        <div className="studio-card-body">
          <p className="studio-card-title"><Link href={rowHref(item)}>{titleOf(item)}</Link></p>
          {meta(item) && <p className="studio-card-meta">{meta(item)}</p>}
          <div className="studio-card-foot">
            <StatusChip status={item.status} publishAt={item.publishAt} />{star(item)}
            <span className="studio-card-date">{shortDate(item.updated)}</span>
            {rowMenu(item)}
          </div>
        </div>
      </li>)}</ul>
      : <div className="studio-table-wrap"><table className="studio-list-table">
        <thead><tr>
          {bulkActions.length > 0 && <th scope="col" className="w-10"><span className="sr-only">Select</span></th>}
          <th scope="col">Title</th><th scope="col">Status</th><th scope="col" className="studio-col-date">Edited</th><th scope="col"><span className="sr-only">Actions</span></th>
        </tr></thead>
        <tbody>{visible.map((item) => <tr key={item.id} data-selected={selected.includes(item.id) || undefined}>
          {bulkActions.length > 0 && <td>{checkbox(item)}</td>}
          <td><div className="studio-row-title">
            {item.thumbnail ? <span className="studio-row-thumb"><Image src={item.thumbnail.url} alt="" fill sizes="48px" style={{ objectFit: "cover" }} /></span> : null}
            <div><Link className="ds-link font-medium" href={rowHref(item)}>{titleOf(item)}</Link>{star(item)}
              {meta(item) && <div className="ds-muted text-xs">{meta(item)}</div>}</div></div></td>
          <td><StatusChip status={item.status} publishAt={item.publishAt} /></td>
          <td className="ds-muted whitespace-nowrap studio-col-date">{shortDate(item.updated)}</td>
          <td><div className="studio-row-actions"><Link className="ds-button ds-button-secondary studio-small-button" href={rowHref(item)}>Edit<span className="sr-only"> {titleOf(item)}</span></Link>{rowMenu(item)}</div></td>
        </tr>)}</tbody>
      </table></div>}
    {pages > 1 && <nav aria-label="Pagination" className="flex items-center gap-3 text-sm">
      <button type="button" className="ds-button ds-button-secondary" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</button>
      <span>Page {current} of {pages}</span>
      <button type="button" className="ds-button ds-button-secondary" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</button>
    </nav>}
  </section>;
}

/** The shared Studio page header (phase R8): title, one-line description and the main action. */
export function StudioPageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return <header className="studio-page-header">
    <div><h1 className="studio-page-title">{title}</h1>{description && <p className="ds-muted mt-1">{description}</p>}</div>
    {actions && <div className="studio-page-actions">{actions}</div>}
  </header>;
}
