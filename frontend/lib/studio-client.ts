"use client";

import { useSyncExternalStore } from "react";

export type StudioFieldErrors = Record<string, string[]>;

// Requests in flight, shared by the whole Studio so the shell can show that work is happening.
let inFlight = 0;
const activityListeners = new Set<() => void>();
function changeActivity(delta: number) {
  inFlight = Math.max(0, inFlight + delta);
  activityListeners.forEach((listener) => listener());
}
function subscribeActivity(listener: () => void) {
  activityListeners.add(listener);
  return () => { activityListeners.delete(listener); };
}
/** How many Studio requests are in progress right now (0 when idle). */
export function useStudioActivity(): number {
  return useSyncExternalStore(subscribeActivity, () => inFlight, () => 0);
}

/** Says what is wrong in words, for problems that no field on the form can show. */
export function describeFieldErrors(fields: StudioFieldErrors): string {
  return Object.entries(fields).map(([name, messages]) => name === "non_field_errors"
    ? messages.join(" ") : `${name.replaceAll("_", " ")}: ${messages.join(" ")}`).join(" · ");
}

export class StudioError extends Error {
  constructor(public status: number, message: string, public fields?: StudioFieldErrors) { super(message); }
}

async function csrf(): Promise<string> {
  const response = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!response.ok) throw new StudioError(response.status, "Unable to prepare the request.");
  return (await response.json()).token;
}

// Two views (the shell check and a data request) can notice an expired access token at the same
// time. Share one refresh so the second call cannot replay the old token, which the backend treats
// as theft and revokes the whole session.
let refreshInFlight: Promise<Response> | null = null;

export async function adminMutation(action: "refresh" | "logout" | "revoke-all") {
  if (action === "refresh") {
    const pending = refreshInFlight;
    if (pending) return pending;
    const run = (async () => fetch("/api/admin/refresh", { method: "POST", headers: { "X-CSRF-Token": await csrf() } }))();
    refreshInFlight = run;
    run.then(() => { refreshInFlight = null; }, () => { refreshInFlight = null; });
    return run;
  }
  return fetch(`/api/admin/${action}`, { method: "POST", headers: { "X-CSRF-Token": await csrf() } });
}

export async function studioRequest<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: object): Promise<T> {
  changeActivity(1);
  try {
    return await runStudioRequest<T>(path, method, body);
  } finally {
    changeActivity(-1);
  }
}

// Each CSRF token fetch replaces the `admin_csrf` cookie, so two writes in flight at once could invalidate each other's
// token (the second token overwrites the first before the first request is checked) and fail with 403. Writes therefore
// run one at a time: fetch a token, send, then let the next write start. Reads are not queued.
let writeQueue: Promise<unknown> = Promise.resolve();

function runStudioRequest<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", body?: object): Promise<T> {
  if (method === "GET") return sendStudioRequest<T>(path, method, body);
  const run = writeQueue.then(() => sendStudioRequest<T>(path, method, body));
  writeQueue = run.catch(() => undefined);
  return run;
}

async function sendStudioRequest<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", body?: object): Promise<T> {
  async function send() {
    const headers: Record<string, string> = {};
    if (method !== "GET") {
      headers["Content-Type"] = "application/json";
      headers["X-CSRF-Token"] = await csrf();
    }
    return fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}), cache: "no-store" });
  }
  let response = await send();
  if (response.status === 401) {
    const refresh = await adminMutation("refresh");
    if (refresh.ok) response = await send();
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const fields = data && typeof data === "object" && "fields" in data && data.fields && typeof data.fields === "object"
      ? (data.fields as StudioFieldErrors) : undefined;
    const message = data && typeof data === "object" && data.error
      ? typeof data.error === "string" ? data.error
        : typeof data.error.message === "string" ? data.error.message : "Request failed."
      : "Request failed.";
    throw new StudioError(response.status, message, fields);
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
