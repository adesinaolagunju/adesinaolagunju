import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * Shows a screenshot inside a browser window, phone or tablet outline. The frame is decoration (drawn in CSS from
 * theme tokens); the screenshot inside keeps its own alt text. `address` is the text in the browser bar (shown only,
 * never a link).
 */
export function DeviceFrame({ kind = "browser", address, caption, className, children }: {
  kind?: "browser" | "phone" | "tablet"; address?: string; caption?: ReactNode; className?: string; children: ReactNode;
}) {
  return <figure className={cn("ui-device", className)} data-kind={kind}>
    <div className="ui-device-body">
      {kind === "browser" && <div className="ui-device-bar" aria-hidden="true">
        <span className="ui-device-dot" /><span className="ui-device-dot" /><span className="ui-device-dot" />
        {address && <span className="ui-device-url">{address}</span>}
      </div>}
      <div className="ui-device-screen">{children}</div>
    </div>
    {caption && <figcaption className="ui-device-caption">{caption}</figcaption>}
  </figure>;
}
