"use client";

import { useId, useState, type FormEvent } from "react";

export function NewsletterForm({ privacyUrl, compact = false }: { privacyUrl: string; compact?: boolean }) {
  const id = useId();
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setState("loading");
    setMessage("");
    try {
      const response = await fetch("/api/newsletter/subscribe", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.get("email"), consent: data.has("consent") }) });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error || "Please try again.");
      form.reset();
      setMessage("If eligible, you will receive an email with a confirmation link. Please check your inbox.");
      setState("success");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Please try again."); setState("error"); }
  }
  if (!privacyUrl) return <p role="status">Newsletter subscriptions are not currently available.</p>;
  const help = `${id}-help`;
  return <form onSubmit={submit} aria-busy={state === "loading"}
    className={`contact-form news-public-form${compact ? " news-public-form--compact" : ""}`}>
    <p id={help} className="ds-muted">Submitting does not reveal whether an address is subscribed. A confirmation link is required.</p>
    <label className="ds-label" htmlFor={`${id}-email`}>Email address
      <input id={`${id}-email`} className="ds-input" type="email" name="email" autoComplete="email"
        maxLength={254} required aria-describedby={help} /></label>
    <label className="ds-check" htmlFor={`${id}-consent`}><input id={`${id}-consent`} type="checkbox" name="consent" required
      aria-describedby={`${id}-consent-copy`} />
      <span id={`${id}-consent-copy`}>I agree to receive the newsletter and have read the <a className="ds-link" href={privacyUrl}>privacy policy</a>.</span></label>
    <button className="ds-button ds-button-primary" disabled={state === "loading"}>
      {state === "loading" ? "Submitting…" : "Subscribe"}</button>
    <div aria-live="polite" aria-atomic="true">
      {state === "success" && <p role="status">{message}</p>}
      {state === "error" && <p role="alert">{message}</p>}
    </div>
  </form>;
}

export function NewsletterTokenAction({ action }: { action: "confirm" | "unsubscribe" }) {
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  async function submit() {
    const token = window.location.hash.slice(1);
    if (!token) { setState("error"); return; }
    setState("loading");
    try {
      const response = await fetch(`/api/newsletter/${action}`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }) });
      if (!response.ok) throw new Error();
      window.history.replaceState(null, "", window.location.pathname);
      setState("success");
    } catch { setState("error"); }
  }
  return <div className="contact-form news-token-action">
    {state !== "success" && <button className="ds-button ds-button-primary" onClick={() => void submit()}
      disabled={state === "loading"}>{state === "loading" ? "Please wait…" : action === "confirm" ? "Confirm subscription" : "Unsubscribe"}</button>}
    <div aria-live="polite" aria-atomic="true">
      {state === "loading" && <p role="status">Verifying your link…</p>}
      {state === "success" && <p role="status">{action === "confirm" ? "Your subscription is confirmed." : "You have been unsubscribed."}</p>}
      {state === "error" && <p role="alert">This link may be invalid or expired, or the service is unavailable. Please try again or request a new subscription.</p>}
    </div>
    <a className="ds-link" href="/newsletter">Return to newsletter</a>
  </div>;
}

export function NewsletterReplacement() {
  const id = useId();
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    setState("loading");
    try {
      const response = await fetch("/api/newsletter/replacement", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }) });
      if (!response.ok) throw new Error();
      setState("success");
    } catch { setState("error"); }
  }
  return <form onSubmit={submit} className="contact-form news-public-form" aria-busy={state === "loading"}
    aria-labelledby={`${id}-heading`}>
    <h2 id={`${id}-heading`} className="text-xl font-semibold">Request a replacement link</h2>
    <label className="ds-label" htmlFor={`${id}-email`}>Email address<input id={`${id}-email`} name="email" type="email"
      className="ds-input" required maxLength={254} /></label>
    <button className="ds-button ds-button-secondary" disabled={state === "loading"}>
      {state === "loading" ? "Submitting…" : "Request link"}</button>
    <div aria-live="polite" aria-atomic="true">
      {state === "success" && <p role="status">If eligible, a replacement link will be sent to your email.</p>}
      {state === "error" && <p role="alert">Unable to request a link. Please try again later.</p>}
    </div>
  </form>;
}
