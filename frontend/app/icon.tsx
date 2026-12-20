import { ImageResponse } from "next/og";
import { getPublicSite } from "@/lib/public-site";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { monogram } from "@/lib/brand-icon";
import { brandColours } from "@/lib/brand-colours";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

/** The browser tab icon: the owner's initials in the theme's colours (navy and gold for Original) (generated from the published display name). */
export default async function Icon() {
  const [result, colours] = await Promise.all([readPublicOrUnavailable(getPublicSite()), brandColours()]);
  const site = optionalPublic(result);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: colours.background, color: colours.text, fontSize: 14, fontWeight: 700 }}>
      {monogram(site?.display_name ?? "")}
      <div style={{ width: 16, height: 2, background: colours.accent, marginTop: 2 }} />
    </div>,
    { ...size },
  );
}
