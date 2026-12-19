"use client";

import { ArrowRight, FileText, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CommandPalette, type CommandGroupData } from "@/components/ui/command-palette";

type Result = { group: string; title: string; url: string };
export type SearchPage = { label: string; href: string };

/**
 * The search palette (phase R3, on the shared CommandPalette). It is loaded on the first click of the Search button
 * (SearchLauncher), mounted open, and unmounted when it closes, so public pages carry none of this code until someone
 * searches. Typing shows suggestions from /api/search and the matching pages of the menu; Enter on "Search for …"
 * opens the full results page.
 */
export default function SearchDialog({ onClosed, pages = [] }: { onClosed: () => void; pages?: SearchPage[] }) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [status, setStatus] = useState("");
  const value = query.trim();

  useEffect(() => {
    if (!value) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("Searching…");
      try {
        const response = await fetch(`/api/search?${new URLSearchParams({ q: value })}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as { results: Result[] };
        setResults(data.results);
        setStatus(data.results.length ? "Suggestions available." : "No suggestions found.");
      } catch {
        if (!controller.signal.aborted) { setResults([]); setStatus("Suggestions unavailable."); }
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [value]);

  const groups = useMemo<CommandGroupData[]>(() => {
    const needle = value.toLowerCase();
    const matchingPages = pages.filter((page) => !needle || page.label.toLowerCase().includes(needle));
    return [
      { heading: "Search", items: value ? [{ id: "search-all", label: `Search for “${value}”`, hint: "All results",
        href: `/search?${new URLSearchParams({ q: value })}`, icon: <Search size={18} /> }] : [] },
      { heading: "Suggestions", items: results.map((result, index) => ({ id: `result-${index}-${result.url}`, label: result.title,
        hint: result.group, href: result.url, icon: <FileText size={18} /> })) },
      { heading: value ? "Pages" : "Go to", items: matchingPages.map((page) => ({ id: `page-${page.href}`, label: page.label,
        href: page.href, icon: <ArrowRight size={18} /> })) },
    ];
  }, [pages, results, value]);

  return <CommandPalette open={open} title="Search the site" inputLabel="Search terms" placeholder="Search articles, work and pages…"
    query={query} onQueryChange={(next) => { setQuery(next); setResults([]); setStatus(""); }}
    onOpenChange={(next) => { setOpen(next); if (!next) onClosed(); }}
    groups={groups} filter={false} status={value ? status : ""} empty={value ? "Type to search, or press Enter for all results." : "Type to search."}
    footer={<><span><kbd className="ui-kbd">↑</kbd> <kbd className="ui-kbd">↓</kbd> to move, <kbd className="ui-kbd">Enter</kbd> to open</span>
      <span><kbd className="ui-kbd">Esc</kbd> to close</span></>} />;
}
