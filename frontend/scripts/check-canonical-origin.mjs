// Production preflight; local development is not required to run this command.
const raw = process.env.NEXT_PUBLIC_SITE_URL;
let valid = false;
try {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  valid = url.protocol === "https:" && !url.username && !url.password && url.pathname === "/"
    && !url.search && !url.hash && host !== "localhost" && !host.endsWith(".localhost")
    && host !== "127.0.0.1" && host !== "[::1]"
    && !host.endsWith(".test") && !host.endsWith(".example") && !host.endsWith(".invalid")
    && host !== "example.com" && host !== "example.org" && host !== "example.net";
} catch { /* reported without the configured value */ }
if (!valid) {
  console.error("Canonical origin is missing or unsuitable for production; review NEXT_PUBLIC_SITE_URL.");
  process.exitCode = 1;
} else {
  console.log("Canonical origin passes basic production preflight.");
}
