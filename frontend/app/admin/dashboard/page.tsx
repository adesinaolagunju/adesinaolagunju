"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MediaLibrary } from "@/components/admin/media-library";
import Link from "next/link";

async function mutation(action: string) {
  const csrf = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!csrf.ok) throw new Error();
  const { token } = await csrf.json();
  return fetch(`/api/admin/${action}`, { method: "POST", headers: { "X-CSRF-Token": token } });
}

export default function AdminDashboard() {
  const router = useRouter();
  const [username, setUsername] = useState<string | null>(null);
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    async function verify() {
      try {
        let response = await fetch("/api/admin/me", { cache: "no-store" });
        if (response.status === 401) {
          const refresh = await mutation("refresh");
          if (refresh.status === 401) {
            router.replace("/admin");
            return;
          }
          if (!refresh.ok) throw new Error();
          response = await fetch("/api/admin/me", { cache: "no-store" });
        }
        if (response.status === 401) {
          router.replace("/admin");
          return;
        }
        if (!response.ok) throw new Error();
        const data: { username: string } = await response.json();
        setUsername(data.username);
      } catch {
        setError("Unable to verify your session. Please try again.");
      }
    }
    void verify();
  }, [router]);

  async function signOut(action: "logout" | "revoke-all") {
    try {
      const response = await mutation(action);
      if (!response.ok) throw new Error();
      router.replace("/admin");
    } catch {
      setError("Unable to sign out. Please try again.");
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      {error ? <p role="alert">{error}</p> : !username ? <p role="status">Verifying session…</p> : (
        <section className="space-y-5">
          <h1 className="text-2xl font-semibold">Administrator dashboard</h1>
          <p>Signed in as {username}.</p>
          <div className="flex flex-wrap gap-4">
            <MediaLibrary />
            <Link href="/admin/design-system" className="rounded border px-4 py-2">Design system</Link>
            <button onClick={() => void signOut("logout")} className="rounded border px-4 py-2">Sign out</button>
            <button onClick={() => void signOut("revoke-all")} className="rounded border px-4 py-2">Sign out all sessions</button>
          </div>
        </section>
      )}
    </main>
  );
}
