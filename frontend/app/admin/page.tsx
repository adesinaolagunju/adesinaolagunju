"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function AdminLogin() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const csrf = await fetch("/api/admin/csrf", { cache: "no-store" });
      if (!csrf.ok) throw new Error();
      const { token } = await csrf.json();
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      if (!response.ok) throw new Error();
      router.replace("/admin/dashboard");
    } catch {
      setError("Unable to sign in. Please check your details and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 items-center px-6 py-16">
      <form onSubmit={submit} className="w-full space-y-5">
        <h1 className="text-2xl font-semibold">Administrator sign in</h1>
        <label className="block">Username
          <input name="username" autoComplete="username" required maxLength={150} className="mt-2 w-full rounded border p-3" />
        </label>
        <label className="block">Password
          <input name="password" type="password" autoComplete="current-password" required maxLength={1024} className="mt-2 w-full rounded border p-3" />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={pending} className="rounded bg-foreground px-5 py-3 text-background disabled:opacity-50">
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
