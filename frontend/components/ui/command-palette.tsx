"use client";

import { Command } from "cmdk";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as Primitive, VisuallyHidden } from "radix-ui";
import type { ReactNode } from "react";
import { usePortalContainer } from "./portal";
import { useReturnFocus } from "./return-focus";

export type CommandEntry = {
  id: string;
  label: string;
  /** Shown at the end of the row, for example the result type. */
  hint?: string;
  icon?: ReactNode;
  /** Where choosing it goes (internal paths use client navigation). */
  href?: string;
  onSelect?: () => void;
  /** Extra words the built-in filter matches. */
  keywords?: string[];
};
export type CommandGroupData = { heading: string; items: CommandEntry[] };

/**
 * A keyboard-first launcher (cmdk inside a Radix Dialog): type to filter, ↑ ↓ to move, Enter to choose, Escape to
 * close; focus returns to whatever opened it. With `filter={false}` the caller supplies already-filtered groups (for
 * example server search results).
 */
export function CommandPalette({
  open, onOpenChange, title, inputLabel, placeholder, query, onQueryChange, groups, filter = true, status, empty = "No matches.", footer,
}: {
  open: boolean; onOpenChange: (open: boolean) => void;
  /** The dialog's accessible name. */
  title: string;
  /** The search field's accessible name. */
  inputLabel: string;
  placeholder?: string;
  query: string; onQueryChange: (query: string) => void;
  groups: CommandGroupData[];
  filter?: boolean;
  /** A polite live message under the list ("Searching…"). */
  status?: string;
  empty?: ReactNode;
  footer?: ReactNode;
}) {
  const router = useRouter();
  const container = usePortalContainer();
  const focus = useReturnFocus();
  function choose(entry: CommandEntry) {
    entry.onSelect?.();
    if (entry.href) {
      onOpenChange(false);
      if (entry.href.startsWith("/")) router.push(entry.href);
      else window.location.assign(entry.href);
    }
  }
  const visible = groups.filter((group) => group.items.length);
  return <Primitive.Root open={open} onOpenChange={onOpenChange}>
    <Primitive.Portal container={container}>
      <Primitive.Overlay className="ui-overlay" />
      <Primitive.Content className="ui-command" aria-describedby={undefined} {...focus}>
        <VisuallyHidden.Root><Primitive.Title>{title}</Primitive.Title></VisuallyHidden.Root>
        <Command label={inputLabel} shouldFilter={filter} loop>
          <div className="ui-command-search">
            <Search aria-hidden="true" size={18} />
            <Command.Input value={query} onValueChange={onQueryChange} placeholder={placeholder} maxLength={150} autoFocus />
          </div>
          <Command.List>
            {(filter || !status) && <Command.Empty>{empty}</Command.Empty>}
            {visible.map((group) => <Command.Group key={group.heading} heading={group.heading}>
              {group.items.map((entry) => <Command.Item key={entry.id} value={entry.id} keywords={[entry.label, ...(entry.keywords ?? [])]}
                onSelect={() => choose(entry)}>
                {entry.icon && <span aria-hidden="true" style={{ display: "contents" }}>{entry.icon}</span>}
                <span className="ui-command-item-label">{entry.label}</span>
                {entry.hint && <span className="ui-command-item-hint">{entry.hint}</span>}
              </Command.Item>)}
            </Command.Group>)}
          </Command.List>
          <p className={status ? "ui-command-status" : "sr-only"} role="status" aria-live="polite">{status}</p>
          {footer && <div className="ui-command-footer">{footer}</div>}
        </Command>
      </Primitive.Content>
    </Primitive.Portal>
  </Primitive.Root>;
}
