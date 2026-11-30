"use client";

import { useEffect, type ReactNode } from "react";
import { Card } from "@/components/design-system/primitives";

export function CrudList<T extends { id: number }>({ items, columns, empty }: {
  items: T[];
  columns: { label: string; cell: (item: T) => ReactNode }[];
  empty: string;
}) {
  if (!items.length) return <p className="ds-muted py-4">{empty}</p>;
  return <div className="studio-table-wrap"><table className="studio-table"><thead><tr>{columns.map((column) => <th key={column.label} scope="col">{column.label}</th>)}</tr></thead><tbody>{items.map((item) => <tr key={item.id}>{columns.map((column) => <td key={column.label}>{column.cell(item)}</td>)}</tr>)}</tbody></table></div>;
}

export function CrudDetail({ children, onSubmit }: { children: ReactNode; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void }) {
  return <Card><form onSubmit={onSubmit} className="grid max-w-3xl gap-5">{children}</form></Card>;
}

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const click = (event: MouseEvent) => {
      const element = event.target instanceof Element ? event.target.closest("a[href]") : null;
      const navigationButton = event.target instanceof Element ? event.target.closest("[data-studio-navigation]") : null;
      const internalLink = element instanceof HTMLAnchorElement && element.origin === window.location.origin &&
        element.href !== window.location.href;
      if ((!internalLink && !navigationButton) || event.defaultPrevented) return;
      if (!window.confirm("You have unsaved changes. Leave without saving?")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", click, true); };
  }, [dirty]);
}
