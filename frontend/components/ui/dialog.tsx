"use client";

import { X } from "lucide-react";
import { Dialog as Primitive, VisuallyHidden } from "radix-ui";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "./cn";
import { IconButton } from "./icon-button";
import { usePortalContainer } from "./portal";
import { useReturnFocus } from "./return-focus";

/**
 * Dialogs and sheets on Radix Dialog: focus moves in and is trapped, Escape and the close button close it, focus
 * returns to the opener, the page behind is inert (aria-hidden, no scroll) and the dialog is named by its title.
 */
export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

type ContentProps = Omit<ComponentPropsWithoutRef<typeof Primitive.Content>, "title"> & {
  /** The accessible name. Shown as the heading unless `hideTitle`. */
  title: ReactNode;
  description?: ReactNode;
  hideTitle?: boolean;
  /** Name of the close button (default "Close"). Pass null to leave it out (then add your own DialogClose). */
  closeLabel?: string | null;
};

function Title({ title, description, hide }: { title: ReactNode; description?: ReactNode; hide: boolean }) {
  const heading = <>
    <Primitive.Title className="ui-dialog-title">{title}</Primitive.Title>
    {description ? <Primitive.Description className="ui-dialog-description">{description}</Primitive.Description> : null}
  </>;
  return hide ? <VisuallyHidden.Root>{heading}</VisuallyHidden.Root> : <div>{heading}</div>;
}

export function DialogContent({ title, description, hideTitle = false, closeLabel = "Close", size = "normal", className, children,
  onOpenAutoFocus, onCloseAutoFocus, ...props }:
  ContentProps & { size?: "normal" | "wide" | "full" }) {
  const container = usePortalContainer();
  const focus = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus);
  return <Primitive.Portal container={container}>
    <Primitive.Overlay className="ui-overlay" />
    <Primitive.Content className={cn("ui-dialog", className)} data-size={size === "normal" ? undefined : size}
      {...(description ? {} : { "aria-describedby": undefined })} {...props} {...focus}>
      <div className="ui-dialog-header">
        <Title title={title} description={description} hide={hideTitle} />
        {closeLabel && <Primitive.Close asChild><IconButton label={closeLabel} icon={<X size={20} />} variant="ghost" tooltip={false} /></Primitive.Close>}
      </div>
      {children}
    </Primitive.Content>
  </Primitive.Portal>;
}

export function DialogFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("ui-dialog-footer", className)}>{children}</div>;
}

/**
 * A panel from an edge of the screen (or the whole screen with side="full"). Same behaviour as DialogContent; the
 * caller lays out the inside, including a close control (DialogClose).
 */
export function SheetContent({ title, description, side = "right", overlay = true, className, children, onOpenAutoFocus, onCloseAutoFocus, ...props }:
  Omit<ContentProps, "hideTitle" | "closeLabel"> & { side?: "right" | "left" | "bottom" | "full"; overlay?: boolean }) {
  const container = usePortalContainer();
  const focus = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus);
  return <Primitive.Portal container={container}>
    {overlay && <Primitive.Overlay className="ui-overlay" />}
    <Primitive.Content className={cn("ui-sheet", className)} data-side={side}
      {...(description ? {} : { "aria-describedby": undefined })} {...props} {...focus}>
      <Title title={title} description={description} hide />
      {children}
    </Primitive.Content>
  </Primitive.Portal>;
}
