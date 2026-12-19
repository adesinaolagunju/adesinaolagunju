import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

/** A placeholder block while content loads. Hidden from assistive technology; announce loading elsewhere. */
export function Skeleton({ className, width, height }: { className?: string; width?: string; height?: string }) {
  return <span aria-hidden="true" className={cn("ui-skeleton", className)} style={{ width, height: height ?? "1rem" }} />;
}

const CALLOUT_ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: XCircle };

/**
 * A highlighted message. `live` announces it when it appears (use for results of an action, not for static notes).
 */
export function Callout({ tone = "info", title, live = false, children, className }: {
  tone?: "info" | "success" | "warning" | "danger"; title?: ReactNode; live?: boolean; children?: ReactNode; className?: string;
}) {
  const Icon = CALLOUT_ICONS[tone];
  const role = live ? (tone === "danger" ? "alert" : "status") : undefined;
  return <div className={cn("ui-callout", className)} data-tone={tone === "info" ? undefined : tone} role={role}>
    <Icon className="ui-callout-icon" aria-hidden="true" size={20} />
    <div className="ui-callout-body">
      {title && <p className="ui-callout-title">{title}</p>}
      {children}
    </div>
  </div>;
}

/** What a list shows when it has nothing yet: an icon, a sentence and, optionally, the action that fills it. */
export function EmptyState({ icon, title, children, action, className }: {
  icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string;
}) {
  return <div className={cn("ui-empty", className)}>
    {icon && <span className="ui-empty-icon" aria-hidden="true">{icon}</span>}
    <p className="ui-empty-title">{title}</p>
    {children && <div>{children}</div>}
    {action}
  </div>;
}
