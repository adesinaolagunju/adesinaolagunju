/**
 * Refuses any backend address that is not on this machine. Used by the e2e build, the Playwright config and the
 * fixture setup: a build or test must never read a deployed API or database.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
export const BACKEND_VARIABLES = ["BACKEND_URL", "PUBLIC_BACKEND_URL"];

/** True when `value` is an http(s) URL whose host is this machine. Anything unparsable is not local. */
export function isLocalUrl(value) {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && LOCAL_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

/** Throws a message that names each backend variable that is missing or points away from this machine. */
export function assertLocalBackends(env) {
  const bad = BACKEND_VARIABLES.filter((name) => !isLocalUrl(env[name] ?? ""));
  if (bad.length === 0) return;
  throw new Error(
    `Refusing to build or test: ${bad.join(" and ")} must be a localhost, 127.0.0.1 or ::1 address ` +
    "(the e2e fixture). Run the e2e build through `npm run build:e2e`, which sets the fixture values.",
  );
}
