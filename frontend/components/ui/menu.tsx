"use client";

import Link from "next/link";
import { DropdownMenu, Popover as PopoverPrimitive } from "radix-ui";
import type { ReactElement, ReactNode } from "react";
import { cn } from "./cn";
import { usePortalContainer } from "./portal";

/**
 * A dropdown menu (phase R8): Radix behaviour (arrow keys, type-ahead, Escape, focus returns to the trigger), theme
 * colours. `trigger` is a single button element.
 */
export function Menu({ trigger, label, align = "end", children }: {
  trigger: ReactElement; label?: string; align?: "start" | "center" | "end"; children: ReactNode;
}) {
  const container = usePortalContainer();
  return <DropdownMenu.Root modal={false}>
    <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
    <DropdownMenu.Portal container={container}>
      <DropdownMenu.Content align={align} sideOffset={6} collisionPadding={8} className="ui-menu" aria-label={label}>{children}</DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}

/** A menu row. Pass `href` for a link (internal paths use client navigation) or `onSelect` for an action. */
export function MenuItem({ icon, href, onSelect, disabled, destructive, external, children }: {
  icon?: ReactNode; href?: string; onSelect?: () => void; disabled?: boolean; destructive?: boolean; external?: boolean; children: ReactNode;
}) {
  const inner = <>{icon && <span className="ui-menu-icon" aria-hidden="true">{icon}</span>}<span>{children}</span></>;
  const className = cn("ui-menu-item", destructive && "is-destructive");
  if (href) return <DropdownMenu.Item asChild disabled={disabled} className={className}>
    {external || !href.startsWith("/") ? <a href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>{inner}</a> : <Link href={href}>{inner}</Link>}
  </DropdownMenu.Item>;
  return <DropdownMenu.Item disabled={disabled} className={className} onSelect={onSelect}>{inner}</DropdownMenu.Item>;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <DropdownMenu.Label className="ui-menu-label">{children}</DropdownMenu.Label>;
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="ui-menu-separator" />;
}

/** A small panel anchored to a button (notifications, quick settings). Not modal; Escape or a click outside closes it. */
export function Popover({ trigger, label, align = "end", open, onOpenChange, className, children }: {
  trigger: ReactElement; label: string; align?: "start" | "center" | "end"; open?: boolean; onOpenChange?: (open: boolean) => void;
  className?: string; children: ReactNode;
}) {
  const container = usePortalContainer();
  return <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
    <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Content align={align} sideOffset={6} collisionPadding={8} className={cn("ui-popover", className)} aria-label={label}>
        {children}
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  </PopoverPrimitive.Root>;
}
