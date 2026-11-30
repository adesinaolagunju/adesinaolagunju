import type { components } from "./schema.generated";

export type PublicCareer = components["schemas"]["PublicCareer"];
export type PublicExperience = components["schemas"]["PublicExperience"];
export type PublicEducation = components["schemas"]["PublicEducation"];
export type PublicCredential = components["schemas"]["PublicCredential"];
export type PublicSkillGroup = components["schemas"]["PublicSkillGroup"];
export type PublicMedia = components["schemas"]["PublicMedia"];

type PartialDate = {
  [key: string]: unknown;
};

export function formatPartial(item: PartialDate, prefix: string): string | null {
  const precision = item[`${prefix}_precision`];
  const year = item[`${prefix}_year`];
  if (typeof precision !== "string" || !precision || typeof year !== "number") return null;
  const value = String(year).padStart(4, "0");
  if (precision === "year") return value;
  const month = item[`${prefix}_month`];
  if (typeof month !== "number") return null;
  const monthValue = String(month).padStart(2, "0");
  if (precision === "month") return `${value}-${monthValue}`;
  const day = item[`${prefix}_day`];
  if (typeof day !== "number") return null;
  return `${value}-${monthValue}-${String(day).padStart(2, "0")}`;
}

export function formatRange(item: PartialDate, currentKey?: string, issued = false): string {
  if (issued) {
    const start = formatPartial(item, "issued");
    const expires = formatPartial(item, "expires");
    return start ? `Issued ${start}${expires ? ` · Expires ${expires}` : ""}` : "";
  }
  const start = formatPartial(item, "start");
  if (currentKey && item[currentKey] === true) return start ? `${start} – Present` : "Present";
  const end = formatPartial(item, "end");
  return start ? `${start}${end ? ` – ${end}` : ""}` : "";
}

export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

export function safeMediaUrl(value: unknown): string | null {
  const url = safeExternalUrl(value);
  if (!url) return null;
  const cloud = process.env.CLOUDINARY_CLOUD_NAME ?? process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME ?? "";
  if (!cloud) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === "res.cloudinary.com" &&
      !parsed.port && parsed.pathname.startsWith(`/${cloud}/image/upload/`)
      ? url : null;
  } catch { return null; }
}
