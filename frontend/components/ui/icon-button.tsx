import { Slot } from "radix-ui";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";
import { Tooltip } from "./tooltip";

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> & {
  /** Required: the accessible name (screen readers) and the tooltip text. */
  label: string;
  /** The icon; it is hidden from assistive technology, which hears `label`. */
  icon: ReactNode;
  variant?: "outline" | "ghost" | "solid" | "inverse";
  size?: "sm" | "md";
  square?: boolean;
  /** Show `label` as a tooltip on hover and focus (default). Pass false inside menus that already show text. */
  tooltip?: boolean;
  /** Render the single child (a link) with the icon-button styles; the child receives the label and icon. */
  asChild?: boolean;
  children?: ReactNode;
};

/**
 * An icon-only control. `label` is required by the type, so an unnamed icon button cannot be written.
 */
export function IconButton({
  label, icon, variant = "outline", size = "md", square = false, tooltip = true, asChild = false, className, children, type, ...props
}: IconButtonProps) {
  const shared = {
    className: cn("ui-icon-button", className),
    "data-variant": variant === "outline" ? undefined : variant,
    "data-size": size === "md" ? undefined : size,
    "data-shape": square ? "square" : undefined,
    "aria-label": label,
  };
  const content = <span aria-hidden="true" style={{ display: "contents" }}>{icon}</span>;
  const control = asChild
    ? <Slot.Root {...shared} {...props}>{content}<Slot.Slottable>{children}</Slot.Slottable></Slot.Root>
    : <button {...shared} type={type ?? "button"} {...props}>{content}</button>;
  return tooltip ? <Tooltip content={label}>{control}</Tooltip> : control;
}
