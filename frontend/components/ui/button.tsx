import { Slot } from "radix-ui";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type ButtonVariant = "solid" | "outline" | "soft" | "ghost" | "link" | "highlight" | "inverse" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** solid (accent), outline, soft, ghost, link; highlight and inverse on the hero/footer colour; danger. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Rounded ends instead of soft corners. */
  pill?: boolean;
  /** Full width. */
  block?: boolean;
  /** Shows a spinner, disables the button and marks it busy. `loadingText` replaces the label meanwhile. */
  loading?: boolean;
  loadingText?: ReactNode;
  /** Render the single child (for example a Next.js `<Link>`) with the button styles instead of a `<button>`. */
  asChild?: boolean;
};

/**
 * The one button. Styling comes from theme tokens only (components/ui/ui.css), so it follows the published theme
 * and dark mode. `asChild` styles a link as a button: `<Button asChild><Link href="/contact">Contact</Link></Button>`.
 */
export function Button({
  variant = "solid", size = "md", pill = false, block = false, loading = false, loadingText, asChild = false,
  className, children, disabled, type, ...props
}: ButtonProps) {
  const shared = {
    className: cn("ui-button", className),
    "data-variant": variant,
    "data-size": size === "md" ? undefined : size,
    "data-shape": pill ? "pill" : undefined,
    "data-block": block ? "" : undefined,
  };
  if (asChild) return <Slot.Root {...shared} {...props}>{children}</Slot.Root>;
  return <button {...shared} type={type ?? "button"} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
    {loading && <span className="ui-spinner" aria-hidden="true" />}
    {loading && loadingText ? loadingText : children}
  </button>;
}
