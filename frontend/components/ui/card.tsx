import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

type CardElement = "div" | "article" | "li" | "section";

/**
 * A surface for one item. With a `CardTitle href`, the whole card is clickable (the title link stretches over it) and
 * the card lifts on hover; keyboard users tab to the one link, and the card shows the focus ring.
 */
export function Card({ as: Element = "div", variant = "plain", padding = "normal", interactive = false, className, children, ...props }:
  HTMLAttributes<HTMLElement> & { as?: CardElement; variant?: "plain" | "muted" | "outline"; padding?: "normal" | "none"; interactive?: boolean }) {
  return <Element className={cn("ui-card", className)} data-variant={variant === "plain" ? undefined : variant}
    data-padding={padding === "none" ? "none" : undefined} data-interactive={interactive ? "" : undefined} {...props}>{children}</Element>;
}

/** Full-bleed media at the top of a card (an image, a DeviceFrame …). `ratio` like "16 / 10". */
export function CardMedia({ ratio, children, className }: { ratio?: string; children: ReactNode; className?: string }) {
  return <div className={cn("ui-card-media", className)} style={ratio ? { aspectRatio: ratio } : undefined}>{children}</div>;
}

export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("ui-card-body", className)}>{children}</div>;
}

/** The card's heading; `href` makes it the card's link (internal paths use Next.js navigation). */
export function CardTitle({ as: Heading = "h3", href, external = false, children, className }: {
  as?: "h2" | "h3" | "h4"; href?: string; external?: boolean; children: ReactNode; className?: string;
}) {
  const link = !href ? children : external
    ? <a className="ui-card-link" href={href} target="_blank" rel="noopener noreferrer">{children}<span className="sr-only"> (opens in a new tab)</span></a>
    : <Link className="ui-card-link" href={href}>{children}</Link>;
  return <Heading className={cn("ui-card-title", className)}>{link}</Heading>;
}

export function CardMeta({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("ui-card-meta", className)}>{children}</p>;
}
