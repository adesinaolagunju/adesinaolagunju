import "server-only";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";

/**
 * Django could not answer usefully: network error, timeout, 5xx, rate limit, or a
 * malformed payload. Public pages turn this into the error boundary (never a 404,
 * never a soft 200), and cached copies keep being served while it lasts.
 */
export class UpstreamUnavailableError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "UpstreamUnavailableError";
    this.status = status;
  }
}

/** A real answer from the backend. `notFound` means the backend said this item does not exist (or is not public). */
export type PublicResult<T> = { ok: true; data: T } | { ok: false; notFound: true };

/**
 * `next build` only: the backend could not answer while prerendering. The cached function returns
 * this instead of throwing (a throw inside a cache fill fails the build). Its cache lifetime is
 * a hole, so nothing is stored, and the render path defers to request time (see `readPublic`).
 * At request time the same read throws `UpstreamUnavailableError` as usual.
 */
export type PublicDeferred = { ok: false; deferred: true };
export type Settled<T> = PublicResult<T> | PublicDeferred;

export function isDeferred<T>(result: Settled<T>): result is PublicDeferred {
  return "deferred" in result;
}

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/** Throw at request time; defer during `next build` so the build does not fail on a sleeping backend. */
function unavailable(error: UpstreamUnavailableError): PublicDeferred {
  if (isBuildPhase()) return { ok: false, deferred: true };
  throw error;
}

/** Client-error statuses that mean "no such public item" rather than "backend broken". */
const NOT_FOUND_STATUSES = new Set([400, 404, 410]);

type Options = {
  /**
   * Dynamic reads (search) must bypass the data cache. Cached callers leave this unset
   * so the `'use cache'` scope owns the lifetime.
   */
  dynamic?: boolean;
};

/**
 * Read one public endpoint from Django.
 *
 * Call this only from inside a `'use cache'` function (or a dynamic read that has
 * already awaited `connection()`).
 *
 * - 2xx with a valid payload  -> `{ ok: true, data }`
 * - 400 / 404 / 410           -> `{ ok: false, notFound: true }`
 * - 5xx, 429, other 4xx        -> throws `UpstreamUnavailableError`
 * - network error or timeout   -> throws `UpstreamUnavailableError`
 * - 2xx with an invalid body   -> throws `UpstreamUnavailableError`
 */
export async function fetchPublic<T>(
  path: string,
  isValid: (value: unknown) => value is T,
  options: Options = {},
): Promise<Settled<T>> {
  let response: Response;
  try {
    response = await fetch(new URL(path, publicBackendUrl), {
      ...(options.dynamic ? { cache: "no-store" as const } : {}),
      redirect: "error",
      signal: publicAbortSignal(),
    });
  } catch {
    return unavailable(new UpstreamUnavailableError("Public backend unreachable or timed out."));
  }
  if (NOT_FOUND_STATUSES.has(response.status)) return { ok: false, notFound: true };
  if (!response.ok) {
    return unavailable(new UpstreamUnavailableError(`Public backend answered ${response.status}.`, response.status));
  }
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    return unavailable(new UpstreamUnavailableError("Public backend returned an unreadable body.", response.status));
  }
  if (!isValid(value)) {
    return unavailable(new UpstreamUnavailableError("Public backend returned an unexpected payload.", response.status));
  }
  return { ok: true, data: value };
}

/** Read a public PDF (résumé). Same classification as fetchPublic; the content type must be PDF. */
/** Phase R11 part 3: the backend names the PDF after the profile ("Ada-Example-Resume.pdf"). Anything else is ignored. */
export function pdfFilename(disposition: string | null): string {
  const name = /filename="([A-Za-z0-9-]{1,80}\.pdf)"/.exec(disposition ?? "")?.[1];
  return name ?? "Resume.pdf";
}

export async function fetchPublicPdf(path: string): Promise<Settled<{ bytes: ArrayBuffer; filename: string }>> {
  let response: Response;
  try {
    response = await fetch(new URL(path, publicBackendUrl), { redirect: "error", signal: publicAbortSignal() });
  } catch {
    return unavailable(new UpstreamUnavailableError("Public backend unreachable or timed out."));
  }
  if (NOT_FOUND_STATUSES.has(response.status)) return { ok: false, notFound: true };
  if (!response.ok) return unavailable(new UpstreamUnavailableError(`Public backend answered ${response.status}.`, response.status));
  if (!(response.headers.get("content-type") ?? "").includes("application/pdf")) return { ok: false, notFound: true };
  return { ok: true, data: { bytes: await response.arrayBuffer(), filename: pdfFilename(response.headers.get("content-disposition")) } };
}

/**
 * Await a cached public read from a render path.
 *
 * During `next build`, a public read that cannot be answered must not fail the build (a sleeping
 * backend would then block every deploy). `connection()` marks just this render as dynamic, so the
 * page is rendered at request time instead. At request time `connection()` returns at once and the
 * error is rethrown to the error boundary. The call sits in a `catch`, outside any `try` that could
 * swallow its signal.
 */
export async function readPublic<T>(read: Promise<Settled<T>>): Promise<PublicResult<T>> {
  const result = await read;
  if (isDeferred(result)) {
    // `connection()` never resolves while prerendering, so the route renders at request time.
    await connection();
    throw new UpstreamUnavailableError("Public backend unavailable.");
  }
  return result;
}

/** A render-path read that may also report "unavailable" (rendered as visible copy, not thrown). */
export type PublicRead<T> = PublicResult<T> | { ok: false; unavailable: true };

/**
 * Like `readPublic`, but a failed read is returned as `{ ok: false, unavailable: true }`
 * so the page can render visible copy in the same response. Thrown errors inside a streamed render
 * (including ones caught by an error boundary) produced blank bodies, and some of them stalled the response.
 * Build-time deferral still hangs (see `readPublic`), so prerendering is unaffected.
 */
export async function readPublicOrUnavailable<T>(read: Promise<Settled<T>>): Promise<PublicRead<T>> {
  try {
    return await readPublic(read);
  } catch {
    // Production hands a cache-fill failure to the render as a sanitised Error, so the class cannot be
    // checked here. Every failed public read is shown as the outage copy; the log line carries no details.
    console.error("public_read_unavailable");
    return { ok: false, unavailable: true };
  }
}

/** Use in a render path: a backend 404 becomes the Next.js not-found page; unavailability keeps throwing. */
export function requirePublic<T>(result: PublicResult<T>): T {
  if (!result.ok) notFound();
  return result.data;
}

/** For optional supporting data (JSON-LD, metadata): a backend 404 means "add nothing"; unavailability still throws. */
export function optionalPublic<T>(result: PublicRead<T>): T | null {
  return result.ok ? result.data : null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
