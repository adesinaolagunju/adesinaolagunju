"use client";

import { useDocumentTitle } from "@/components/shared/use-document-title";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function AdminLogin() {
  const router = useRouter();
  useDocumentTitle("Administrator sign in");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  // Phase R11 part 3: on a fresh install (no owner yet, SETUP_TOKEN set) point to the setup wizard.
  useEffect(() => {
    let active = true;
    fetch("/api/setup/status", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data: unknown) => { if (active && data && typeof data === "object" && "state" in data && data.state === "open") setSetupOpen(true); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const csrf = await fetch("/api/admin/csrf", { cache: "no-store" });
      if (!csrf.ok) throw new Error();
      const { token } = await csrf.json();
      const code = String(form.get("code") ?? "");
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify({ username: form.get("username"), password: form.get("password"),
                               ...(code ? { code } : {}) }),
      });
      if (!response.ok) {
        setError(response.status === 429
          ? "Too many sign-in attempts. Please wait a moment and try again."
          : response.status === 503 || response.status === 504
            ? "The sign-in service is temporarily unavailable. Please try again."
            : "Unable to sign in. Please check your details and try again.");
        return;
      }
      const data: unknown = await response.json().catch(() => null);
      if (data && typeof data === "object" && "two_factor_required" in data && data.two_factor_required === true) {
        setNotice("Enter your authenticator code or one unused recovery code, then sign in again.");
        return;
      }
      router.replace("/admin/dashboard");
    } catch {
      setError("Unable to sign in. Please check your details and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main id="studio-content" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-1 items-center px-6 py-16">
      <form onSubmit={submit} className="w-full space-y-5">
        <h1 className="text-2xl font-semibold">Administrator sign in</h1>
        {setupOpen && <p className="ds-card text-sm" role="status">This site has no owner yet. <a className="font-semibold underline" href="/admin/setup">Set up your site</a> to create your account.</p>}
        <label className="block">Username
          <input name="username" autoComplete="username" required maxLength={150} className="mt-2 w-full rounded border p-3" />
        </label>
        <label className="block">Password
          <input name="password" type="password" autoComplete="current-password" required maxLength={1024} className="mt-2 w-full rounded border p-3" />
        </label>
        <label className="block">Authenticator code or recovery code (if enabled)
          <input name="code" inputMode="text" autoComplete="one-time-code" maxLength={64} className="mt-2 w-full rounded border p-3" />
        </label>
        <p className="text-sm ds-muted">No public signup or password reset is available. Lost access requires a saved recovery code or the site owner.</p>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        <button disabled={pending} className="rounded bg-foreground px-5 py-3 text-background disabled:opacity-50">
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
