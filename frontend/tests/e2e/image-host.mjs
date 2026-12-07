// Isolated HTTPS image host for Playwright and Lighthouse. It stands in for res.cloudinary.com: Chromium maps
// res.cloudinary.com to this server with --host-resolver-rules, so the browser loads the same Cloudinary-shaped
// URLs the fixture returns. Serves only the neutral brand placeholders in tests/e2e/fixtures/brand-images.
// The certificate is generated locally into tests/e2e/.tls (git-ignored) and is valid for res.cloudinary.com only.
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.E2E_IMAGE_PORT ?? 14203);
const tls = path.join(here, ".tls");
const key = path.join(tls, "key.pem");
const cert = path.join(tls, "cert.pem");
const images = path.join(here, "fixtures", "brand-images");

if (!existsSync(cert) || !existsSync(key)) {
  mkdirSync(tls, { recursive: true });
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-keyout", key, "-out", cert,
    "-subj", "/CN=res.cloudinary.com", "-addext", "subjectAltName=DNS:res.cloudinary.com"], { stdio: "ignore" });
}

// The first character of a Cloudinary public id picks the placeholder, so each id always gets the same image.
const slots = {
  a: "portrait.jpg", b: "project-1.jpg", c: "project-2.jpg", d: "project-3.jpg",
  e: "gallery-1.jpg", f: "gallery-2.jpg", g: "gallery-3.jpg", h: "gallery-4.jpg",
};

const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (request, response) => {
  if (request.url === "/health") { response.writeHead(200, { "content-type": "text/plain" }); response.end("ok"); return; }
  const match = /^\/[a-zA-Z0-9_-]+\/image\/upload\/[^?#]*\/([a-f0-9])[a-f0-9]*\.[a-z]+$/.exec(request.url ?? "");
  const file = slots[match?.[1] ?? "a"] ?? "gallery-1.jpg";
  const body = readFileSync(path.join(images, file));
  response.writeHead(200, { "content-type": "image/jpeg", "cache-control": "public, max-age=300", "content-length": body.length });
  response.end(body);
});
server.listen(port, "127.0.0.1", () => console.log(`image host on https://127.0.0.1:${port}`));
