import { ImageResponse } from "next/og";
import { getPublicSite } from "@/lib/public-site";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { brandColours } from "@/lib/brand-colours";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Site preview";

/** The default social preview in the theme's colours: the owner's name and headline, an accent rule, and the host name. */
export default async function OpenGraphImage() {
  const [result, colours] = await Promise.all([readPublicOrUnavailable(getPublicSite()), brandColours()]);
  const site = optionalPublic(result);
  const name = site?.display_name || "Home";
  const headline = site?.headline || "";
  const host = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: colours.background, color: colours.text, padding: 80 }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.05 }}>{name}</div>
        {headline && <div style={{ fontSize: 38, marginTop: 24, opacity: 0.9 }}>{headline}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ width: 160, height: 4, background: colours.accent }} />
        {host && <div style={{ fontSize: 28, opacity: 0.8 }}>{host}</div>}
      </div>
    </div>,
    { ...size },
  );
}
