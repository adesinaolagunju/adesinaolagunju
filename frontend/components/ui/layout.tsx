import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

/** The page column: 1280px wide at most, with side gutters. */
export function Container({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("ui-container", className)} {...props}>{children}</div>;
}

/**
 * A page section with an optional heading block (eyebrow, title, intro) and actions beside it.
 * Variants: plain, tinted (muted card colour) and primary (the hero/footer colour, with readable text and focus).
 */
export function Section({ id, eyebrow, title, intro, actions, variant = "plain", headingLevel = 2, contained = true, className, children }: {
  id?: string; eyebrow?: ReactNode; title?: ReactNode; intro?: ReactNode; actions?: ReactNode;
  variant?: "plain" | "tinted" | "primary"; headingLevel?: 1 | 2 | 3; contained?: boolean; className?: string; children?: ReactNode;
}) {
  const Heading = `h${headingLevel}` as "h1" | "h2" | "h3";
  const headingId = id && title ? `${id}-title` : undefined;
  const head = (eyebrow || title || intro || actions) && <div className="ui-section-head">
    <div className="ui-section-heading">
      {eyebrow && <p className="ui-eyebrow">{eyebrow}</p>}
      {title && <Heading id={headingId} className="ui-section-title">{title}</Heading>}
      {intro && <p className="ui-section-intro">{intro}</p>}
    </div>
    {actions && <div className="ui-section-actions">{actions}</div>}
  </div>;
  const body = <>{head}{children}</>;
  return <section id={id} aria-labelledby={headingId} className={cn("ui-section", className)} data-variant={variant === "plain" ? undefined : variant}>
    {contained ? <div className="ui-container">{body}</div> : body}
  </section>;
}
