import type { ReactElement } from "react";
import type { BrandColours } from "@/lib/brand-colours";

/** The host name of the public site, for the card footer (empty when the site URL is not set). */
export function siteHost(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/**
 * A generated 1200x630 social card in the theme's colours (phase R12; navy and gold for Original): an optional kicker, the item title and an optional detail line,
 * and the owner's site name. Rendered by `next/og` in each `opengraph-image` route. Only the text the caller passes
 * (the owner's data) is shown.
 */
export function OgCard({ kicker, title, detail, site, host, colours }: {
  kicker?: string; title: string; detail?: string; site: string; host: string; colours: BrandColours;
}): ReactElement {
  const titleSize = title.length > 90 ? 52 : title.length > 50 ? 64 : 76;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
      background: colours.background, color: colours.text, padding: 80 }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {kicker && <div style={{ fontSize: 30, color: colours.accent, marginBottom: 20 }}>{kicker}</div>}
        <div style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1.1 }}>{title}</div>
        {detail && <div style={{ fontSize: 32, marginTop: 24, opacity: 0.9 }}>{detail}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ fontSize: 28, opacity: 0.9 }}>{site}</div>
        {host && <div style={{ fontSize: 24, opacity: 0.7 }}>{host}</div>}
      </div>
    </div>
  );
}
