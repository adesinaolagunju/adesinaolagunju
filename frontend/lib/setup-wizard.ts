/** Phase R11 part 3: the first-run setup wizard's steps, answers and error routing (client-safe, no server code). */

export type SetupState = "open" | "closed" | "unconfigured";
export type SetupCheck = { key: string; label: string; ok: boolean; required: boolean; detail: string };
export type SetupTheme = { key: string; name: string; description: string; colours: Record<"primary" | "accent" | "highlight" | "background" | "text", string> };
export type SetupOptions = {
  checks: SetupCheck[];
  purposes: { key: string; name: string }[];
  themes: SetupTheme[];
  platforms: { key: string; name: string }[];
};
export type SocialRow = { platform: string; url: string };
export type SetupAnswers = {
  username: string; email: string; password: string; confirm: string;
  display_name: string; headline: string; bio: string; location: string;
  purposes: string[]; theme: string;
  contact_email: string; show_contact_email: boolean; whatsapp_number: string; social: SocialRow[];
  import_next: boolean; go_live: boolean;
};

export const STEPS = [
  { key: "token", title: "Setup token" },
  { key: "check", title: "System check" },
  { key: "account", title: "Your account" },
  { key: "about", title: "About you" },
  { key: "purpose", title: "What is this site for?" },
  { key: "look", title: "Look and feel" },
  { key: "contact", title: "Contact and social" },
  { key: "import", title: "Quick start" },
  { key: "publish", title: "Publish" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];

export const EMPTY_ANSWERS: SetupAnswers = {
  username: "", email: "", password: "", confirm: "",
  display_name: "", headline: "", bio: "", location: "",
  purposes: [], theme: "original",
  contact_email: "", show_contact_email: false, whatsapp_number: "", social: [],
  import_next: false, go_live: false,
};

/** Which step shows the backend's message for each field. */
const FIELD_STEP: Record<string, StepKey> = {
  token: "token",
  username: "account", email: "account", password: "account",
  display_name: "about", headline: "about", bio: "about", location: "about",
  purposes: "purpose", theme: "look",
  contact_email: "contact", show_contact_email: "contact", whatsapp_number: "contact", social: "contact",
};

export function stepIndex(key: StepKey): number {
  return STEPS.findIndex((step) => step.key === key);
}

/** The first step that has an error, so the wizard can go back to it (the last step for form-wide errors). */
export function firstErrorStep(fields: Record<string, string[]>): number {
  const steps = Object.keys(fields).map((field) => stepIndex(FIELD_STEP[field] ?? "publish"));
  return steps.length ? Math.min(...steps) : stepIndex("publish");
}

/** Checks the browser can do before sending (the backend checks everything again). */
export function stepErrors(step: StepKey, answers: SetupAnswers): Record<string, string> {
  const errors: Record<string, string> = {};
  if (step === "account") {
    if (!answers.username.trim()) errors.username = "Choose a username.";
    if (!answers.email.trim()) errors.email = "Enter your email address.";
    if (answers.password.length < 8) errors.password = "Use at least 8 characters.";
    else if (answers.password !== answers.confirm) errors.confirm = "The two passwords are different.";
  }
  if (step === "about" && !answers.display_name.trim()) errors.display_name = "Enter the name to show on your site.";
  if (step === "contact") {
    if (answers.show_contact_email && !answers.contact_email.trim()) errors.contact_email = "Enter the email address to show.";
    answers.social.forEach((row, index) => {
      if (!row.url.trim()) errors[`social-${index}`] = "Enter the web address, or remove this link.";
      else if (!/^https?:\/\//i.test(row.url.trim())) errors[`social-${index}`] = "Start the address with https://.";
    });
  }
  return errors;
}

/** The request body for ``complete``. The confirmation and the "import next" choice stay in the browser. */
export function completeBody(token: string, answers: SetupAnswers) {
  return {
    token,
    username: answers.username.trim(), email: answers.email.trim(), password: answers.password,
    display_name: answers.display_name.trim(), headline: answers.headline.trim(), bio: answers.bio.trim(),
    location: answers.location.trim(), purposes: answers.purposes, theme: answers.theme,
    contact_email: answers.contact_email.trim(), show_contact_email: answers.show_contact_email,
    whatsapp_number: answers.whatsapp_number.trim(),
    social: answers.social.map((row) => ({ platform: row.platform, url: row.url.trim() })),
    go_live: answers.go_live,
  };
}

export function isSetupOptions(data: unknown): data is SetupOptions {
  if (!data || typeof data !== "object") return false;
  const value = data as Record<string, unknown>;
  return ["checks", "purposes", "themes", "platforms"].every((key) => Array.isArray(value[key]));
}
