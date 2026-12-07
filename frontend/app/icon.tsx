import { ImageResponse } from "next/og";
import { getPublicSite } from "@/lib/public-site";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { monogram } from "@/lib/brand-icon";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

/** The browser tab icon: the owner's initials on navy, with a gold rule (generated from the published display name). */
export default async function Icon() {
  const site = optionalPublic(await readPublicOrUnavailable(getPublicSite()));
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#14213D", color: "#FAFAF7", fontSize: 14, fontWeight: 700 }}>
      {monogram(site?.display_name ?? "")}
      <div style={{ width: 16, height: 2, background: "#E5B45A", marginTop: 2 }} />
    </div>,
    { ...size },
  );
}
