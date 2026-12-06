import "server-only";

const configured = Number(process.env.PUBLIC_UPSTREAM_TIMEOUT_MS);

/** Bounded wait for the Django origin on public, read-only pages. */
export const publicTimeoutMs = Number.isFinite(configured) && configured >= 1000
  ? Math.min(configured, 120000)
  : 10000;

export function publicAbortSignal(): AbortSignal {
  return AbortSignal.timeout(publicTimeoutMs);
}

/**
 * Origin for public, read-only requests. Local development can point this at a
 * fast deployment while admin traffic keeps using the local BACKEND_URL.
 */
export const publicBackendUrl =
  process.env.PUBLIC_BACKEND_URL ?? process.env.BACKEND_URL ?? "http://localhost:8001";
