import "server-only";
import { connection } from "next/server";

function httpsUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    return parsed.href;
  } catch { return null; }
}

export function newsletterPrivacyUrl(): string | null {
  return httpsUrl(process.env.NEWSLETTER_PRIVACY_URL);
}

/**
 * Server-side gate: no form, link or public API is exposed until configuration passes.
 * The backend validator is authoritative; this request only mirrors its boolean result.
 */
export async function newsletterAvailable(): Promise<boolean> {
  const enabled = ["true", "1", "yes", "on"].includes((process.env.NEWSLETTER_ENABLED ?? "").trim().toLowerCase());
  if (!enabled || !newsletterPrivacyUrl() || !process.env.NEWSLETTER_PRIVACY_POLICY_VERSION?.trim()
    || !process.env.NEWSLETTER_SENDER_NAME?.trim() || !process.env.NEWSLETTER_MAILING_ADDRESS?.trim()) return false;
  await connection();
  try {
    const url = new URL("/api/v1/public/newsletter/status", process.env.BACKEND_URL ?? "http://localhost:8000");
    const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000) });
    if (!response.ok) return false;
    const data: unknown = await response.json();
    return !!data && typeof data === "object" && "available" in data && data.available === true;
  } catch {
    return false;
  }
}
