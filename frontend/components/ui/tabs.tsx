"use client";

import { Tabs as Primitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type TabItem = { value: string; label: ReactNode; content: ReactNode };

/**
 * Tabs (Radix): arrow keys move between tabs, Home/End jump, the panel is labelled by its tab. Use for switching
 * views of the same thing, not for navigation between pages.
 */
export function Tabs({ items, label, value, defaultValue, onValueChange, className }: {
  items: TabItem[]; label: string; value?: string; defaultValue?: string; onValueChange?: (value: string) => void; className?: string;
}) {
  return <Primitive.Root className={className} value={value} defaultValue={defaultValue ?? items[0]?.value} onValueChange={onValueChange}>
    <Primitive.List className="ui-tabs-list" aria-label={label}>
      {items.map((item) => <Primitive.Trigger key={item.value} value={item.value} className="ui-tab">{item.label}</Primitive.Trigger>)}
    </Primitive.List>
    {items.map((item) => <Primitive.Content key={item.value} value={item.value} className={cn("ui-tab-panel")}>{item.content}</Primitive.Content>)}
  </Primitive.Root>;
}
