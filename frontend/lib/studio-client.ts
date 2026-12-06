"use client";

export type StudioFieldErrors = Record<string, string[]>;

export class StudioError extends Error {
  constructor(public status: number, message: string, public fields?: StudioFieldErrors) { super(message); }
}

async function csrf(): Promise<string> {
  const response = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!response.ok) throw new StudioError(response.status, "Unable to prepare the request.");
  return (await response.json()).token;
}

export async function adminMutation(action: "refresh" | "logout" | "revoke-all") {
  return fetch(`/api/admin/${action}`, { method: "POST", headers: { "X-CSRF-Token": await csrf() } });
}

export async function studioRequest<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: object): Promise<T> {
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
