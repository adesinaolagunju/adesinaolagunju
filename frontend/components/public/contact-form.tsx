"use client";
import { useRef, useState, type FormEvent } from "react";

export function ContactForm() {
  const key = useRef<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const data = new FormData(element);
    if (!key.current) key.current = crypto.randomUUID();
    setState("sending"); setError("");
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submission_key: key.current, name: data.get("name"), email: data.get("email"),
          subject: data.get("subject"), message: data.get("message"), consent: data.has("consent"), website: data.get("website") }) });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error ?? "Unable to send. Please retry.");
      }
      element.reset(); key.current = null; setState("success");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to send. Please retry."); setState("error"); }
  }
  return <form onSubmit={submit} className="contact-form">
    <label className="ds-label">Name<input className="ds-input" name="name" autoComplete="name" maxLength={120} required /></label>
    <label className="ds-label">Email<input className="ds-input" name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label className="ds-label">Subject<input className="ds-input" name="subject" maxLength={180} required /></label>
    <label className="ds-label">Message<textarea className="ds-input" name="message" rows={7} minLength={10} maxLength={5000} required /></label>
    <div className="contact-honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    <label className="ds-check"><input type="checkbox" name="consent" required /> I consent to my details being stored to respond to this message.</label>
    <button className="ds-button ds-button-primary" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send message"}</button>
    {state === "success" && <p role="status">Thank you. Your message was received.</p>}
    {state === "error" && <p role="alert">{error}</p>}
  </form>;
}
