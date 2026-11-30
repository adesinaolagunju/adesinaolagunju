import "server-only";
import { connection } from "next/server";
import type { PrivacySnapshot } from "./analytics";

export async function getPrivacySnapshot(): Promise<PrivacySnapshot | null> {
  await connection();
  try {
    const response = await fetch(new URL("/api/v1/public/privacy", process.env.BACKEND_URL ?? "http://localhost:8000"), {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const value: unknown = await response.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as PrivacySnapshot;
  } catch {
    return null;
  }
}
