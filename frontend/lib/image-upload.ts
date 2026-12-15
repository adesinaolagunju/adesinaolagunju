"use client";

import type { MediaAsset } from "@/components/admin/media-library";

/** Image types and size the backend accepts. */
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

const CAMERA_TOKEN = /^(img|dsc|dscn|dcim|pxl|screenshot|whatsapp|wa|signal|scan|copy|final|edited|v\d+|\d+)$/i;
const APP_NAME = /^(img|dsc|dscn|dcim|pxl|screenshot|whatsapp|wa|signal|scan)$/i;

/**
 * Readable text from a file name, for alt text and titles: "team-launch_day 2024.jpg" becomes "Team launch day 2024".
 * Camera and app names ("IMG_20240101_1234", "WhatsApp Image ...") carry no meaning, so those parts are dropped;
 * a year is kept. With nothing left the result is empty, and the caller supplies a fallback.
 */
export function textFromFileName(name: string): string {
  const base = name.replace(/\.[a-z0-9]{2,5}$/i, "");
  // "Photo" and "Image" are kept ("team-photo"), except in camera and app names ("WhatsApp Image ...").
  const fromApp = base.split(/[\s_\-.+()[\],]+/).some((word) => APP_NAME.test(word));
  // Whole words are checked first ("WhatsApp"), then joined words are split ("speakingAtConference").
  const words = base.split(/[\s_\-.+()[\],]+/).filter(Boolean)
    .filter((word) => /^(19|20)\d{2}$/.test(word) || !(CAMERA_TOKEN.test(word) || (fromApp && /^(photo|image)$/i.test(word))))
    .flatMap((word) => word.replace(/([a-z])([A-Z])/g, "$1 $2").split(" "));
  const kept = words;
  // Numbers and little words ("at", "of") alone do not describe a picture.
  const meaningful = kept.filter((word) => !/^\d+$/.test(word) && !/^(at|of|on|in|the|a|an|and|to|by|for)$/i.test(word));
  if (!meaningful.length) return "";
  const text = kept.join(" ").replace(/\s+/g, " ").trim().slice(0, 250);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Alt text for an upload: from the file name, or a plain description when the name says nothing. */
export function altFromFileName(name: string, fallback = "Photo"): string {
  return textFromFileName(name) || fallback;
}

/** Problems a file has before it is sent, in words. */
export function imageProblem(file: File): string {
  if (!IMAGE_ACCEPT.split(",").includes(file.type)) return `${file.name}: use a JPEG, PNG or WebP image.`;
  if (file.size > IMAGE_MAX_BYTES) return `${file.name}: the image is larger than 8 MB.`;
  return "";
}

/**
 * Uploads one image as public, with alt text from its file name, and returns it ready to use.
 * If the same image is already in the library, that one is returned instead.
 */
export async function uploadImage(file: File, options: { alt?: string; caption?: string; visibility?: "public" | "private" } = {}): Promise<MediaAsset> {
  const problem = imageProblem(file);
  if (problem) throw new Error(problem);
  const csrf = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!csrf.ok) throw new Error("Your session has ended. Sign in again.");
  const token = (await csrf.json()).token as string;
  const body = new FormData();
  body.set("file", file);
  body.set("alt", (options.alt ?? altFromFileName(file.name)).slice(0, 250));
  if (options.caption) body.set("caption", options.caption);
  body.set("visibility", options.visibility ?? "public");
  const response = await fetch("/api/media", { method: "POST", headers: { "X-CSRF-Token": token }, body });
  const data = await response.json().catch(() => ({}));
  if (response.status === 409 && data?.existing) return data.existing as MediaAsset;
  if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "Upload failed. Please retry.");
  return data as MediaAsset;
}
