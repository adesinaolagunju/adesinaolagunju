import { X } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

/**
 * A small status or category label. The meaning must be in the text ("Verified", "Draft"), never only in the colour.
 */
export function Badge({ tone = "neutral", outline = false, size = "sm", icon, className, children, ...props }:
  HTMLAttributes<HTMLSpanElement> & { tone?: Tone; outline?: boolean; size?: "sm" | "md"; icon?: ReactNode }) {
  return <span className={cn("ui-badge", className)} data-tone={tone} data-variant={outline ? "outline" : undefined}
    data-size={size === "md" ? "md" : undefined} {...props}>
    {icon && <span aria-hidden="true" style={{ display: "contents" }}>{icon}</span>}{children}
  </span>;
}

/** A tag or filter value; with `onRemove` it gets a "Remove …" button. */
export function Chip({ children, onRemove, removeLabel, tone = "neutral", className }: {
  children: ReactNode; onRemove?: () => void; removeLabel?: string; tone?: Tone; className?: string;
}) {
  const name = removeLabel ?? (typeof children === "string" ? `Remove ${children}` : "Remove");
  return <Badge tone={tone} size="md" className={className}>
    {children}
    {onRemove && <button type="button" className="ui-chip-remove" aria-label={name} onClick={onRemove}><X aria-hidden="true" size={14} /></button>}
  </Badge>;
}
