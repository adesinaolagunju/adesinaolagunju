/** Phase R10: a service's optional price, as sent by the backend (null when hidden or "Service prices" is off). */
export type ServicePrice = { mode: "from" | "quote"; ngn: number | null; usd: number | null; unit: PriceUnit; note: string };
export type PriceUnit = "project" | "month" | "day" | "hour";

export const PRICE_UNITS: Record<PriceUnit, string> = { project: "per project", month: "per month", day: "per day", hour: "per hour" };

function amount(value: unknown, max: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max ? value : null;
}

/** A validated price, or null. Anything malformed hides the price rather than showing a wrong one. */
export function parsePrice(value: unknown): ServicePrice | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const unit = typeof raw.unit === "string" && raw.unit in PRICE_UNITS ? raw.unit as PriceUnit : "project";
  const note = typeof raw.note === "string" ? raw.note.trim().slice(0, 120) : "";
  if (raw.mode === "quote") return { mode: "quote", ngn: null, usd: null, unit, note };
  if (raw.mode !== "from") return null;
  const ngn = amount(raw.ngn, 10 ** 12);
  const usd = amount(raw.usd, 10 ** 9);
  return ngn || usd ? { mode: "from", ngn, usd, unit, note } : null;
}

/** Digits grouped with commas, the same on the server and in every browser. */
function grouped(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** "From ₦500,000 / $350 per project", or "Contact for a quote". The note is shown separately. */
export function formatPrice(price: ServicePrice, quoteLabel = "Contact for a quote"): { amount: string; unit: string } {
  if (price.mode === "quote") return { amount: quoteLabel, unit: "" };
  const parts = [price.ngn ? `₦${grouped(price.ngn)}` : "", price.usd ? `$${grouped(price.usd)}` : ""].filter(Boolean);
  return { amount: `From ${parts.join(" / ")}`, unit: PRICE_UNITS[price.unit] };
}
