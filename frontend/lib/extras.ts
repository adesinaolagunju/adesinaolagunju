/** Phase R10 part 2: stats, How I work steps, FAQ, awards and languages (client-safe types and parsing). */
export type Stat = { value: string; suffix: string; label: string };
export type ProcessStep = { title: string; description: string };
export type FaqScope = "general" | "services" | "contact";
export type Faq = { question: string; answer: string; scope: FaqScope };
export type Award = { title: string; issuer: string; year: number | null; description: string; url: string };
export type Language = { name: string; proficiency: string; proficiency_label: string };
export type Extras = { process_steps: ProcessStep[]; faqs: Faq[]; awards: Award[]; languages: Language[] };

export const NO_EXTRAS: Extras = { process_steps: [], faqs: [], awards: [], languages: [] };
/** The Services page's steps until the owner publishes their own (Studio ▸ More content ▸ How I work). */
export const DEFAULT_STEPS: ProcessStep[] = ["Enquiry", "Scoping call", "Proposal", "Build", "Handover"].map((title) => ({ title, description: "" }));

const SCOPES: FaqScope[] = ["general", "services", "contact"];
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const records = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object") : []);

function httpUrl(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

export function parseStats(value: unknown): Stat[] {
  return records(value).flatMap((raw) => {
    const stat = { value: text(raw.value, 12), suffix: text(raw.suffix, 4), label: text(raw.label, 60) };
    return stat.value && stat.label ? [stat] : [];
  }).slice(0, 8);
}

/** Validated extras; entries missing their required text are dropped. */
export function parseExtras(value: unknown): Extras {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    process_steps: records(raw.process_steps).flatMap((entry) => {
      const title = text(entry.title, 80);
      return title ? [{ title, description: text(entry.description, 300) }] : [];
    }).slice(0, 12),
    faqs: records(raw.faqs).flatMap((entry) => {
      const question = text(entry.question, 200);
      const answer = text(entry.answer, 3000);
      const scope = SCOPES.includes(entry.scope as FaqScope) ? entry.scope as FaqScope : "general";
      return question && answer ? [{ question, answer, scope }] : [];
    }).slice(0, 50),
    awards: records(raw.awards).flatMap((entry) => {
      const title = text(entry.title, 160);
      const year = typeof entry.year === "number" && Number.isInteger(entry.year) ? entry.year : null;
      return title ? [{ title, issuer: text(entry.issuer, 160), year, description: text(entry.description, 500), url: httpUrl(entry.url) }] : [];
    }).slice(0, 50),
    languages: records(raw.languages).flatMap((entry) => {
      const name = text(entry.name, 60);
      return name ? [{ name, proficiency: text(entry.proficiency, 14), proficiency_label: text(entry.proficiency_label, 40) }] : [];
    }).slice(0, 30),
  };
}

/** The questions for one page: its own and the general ones, in the owner's order. */
export function faqsFor(faqs: Faq[], page: "services" | "contact"): Faq[] {
  return faqs.filter((item) => item.scope === page || item.scope === "general");
}
