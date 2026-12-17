"use client";
import { useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

export type EnquiryType = { value: string; label: string };
/** Used when the site data has no list (an older backend). The owner adds more types in the Studio. */
export const ENQUIRY_TYPES: EnquiryType[] = [
  { value: "collaboration", label: "Collaboration" }, { value: "job", label: "Job" }, { value: "mobile_app", label: "Mobile app" },
  { value: "teaching_speaking", label: "Teaching or speaking" }, { value: "web_project", label: "Web project" }, { value: "other", label: "Other" },
];

/** The enquiry type named in ?type= (read in the browser, so the page itself stays static). */
export function enquiryFromQuery(value: string | null, types: readonly EnquiryType[] = ENQUIRY_TYPES): string {
  return types.some((item) => item.value === value) ? String(value) : "other";
}

export function ContactForm({ types = ENQUIRY_TYPES }: { types?: readonly EnquiryType[] }) {
  const options = types.length ? types : ENQUIRY_TYPES;
  const params = useSearchParams();
  const initialType = enquiryFromQuery(params.get("type"), options);
  const key = useRef<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const data = new FormData(element);
    if (!key.current) key.current = crypto.randomUUID();
    setState("sending"); setError(""); setSentTo("");
    const address = String(data.get("email") ?? "");
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submission_key: key.current, name: data.get("name"), email: data.get("email"),
          subject: data.get("subject"), enquiry_type: data.get("enquiry_type"), message: data.get("message"), consent: data.has("consent"), website: data.get("website") }) });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error ?? "Unable to send. Please retry.");
      }
      element.reset(); key.current = null; setSentTo(address); setState("success");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to send. Please retry."); setState("error"); }
  }
  return <form onSubmit={submit} className="contact-form">
    <label className="ds-label">Name<input className="ds-input" name="name" autoComplete="name" maxLength={120} required /></label>
    <label className="ds-label">Email<input className="ds-input" name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label className="ds-label">Enquiry type<select className="ds-input" name="enquiry_type" defaultValue={initialType}>
      {options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
    <label className="ds-label">Subject<input className="ds-input" name="subject" maxLength={180} required /></label>
    <label className="ds-label">Message<textarea className="ds-input" name="message" rows={7} minLength={10} maxLength={5000} required /></label>
    <div className="contact-honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    <label className="ds-check"><input type="checkbox" name="consent" required /> I consent to my details being stored to respond to this message.</label>
    <button className="ds-button ds-button-primary" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send message"}</button>
    {state === "success" && <p role="status" className="contact-success">Message sent. I&apos;ll reply to {sentTo} soon.</p>}
    {state === "error" && <p role="alert" className="contact-error">{error || "Your message was not sent. Please check the form and try again."}</p>}
  </form>;
}
