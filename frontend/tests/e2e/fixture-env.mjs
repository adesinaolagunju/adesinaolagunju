/**
 * The environment every e2e build and server runs with. Each backend-related variable is set explicitly, so a
 * developer's .env.local (which may point public reads at a deployed API) is never read for these values: an
 * explicit process variable wins over .env files in Next.js. Keep this list in step with .env.example.
 */
export const FIXTURE_PORTS = { site: 14200, backend: 14201, image: 14203 };

export const FIXTURE_ENV = Object.freeze({
  BACKEND_URL: `http://127.0.0.1:${FIXTURE_PORTS.backend}`,
  PUBLIC_BACKEND_URL: `http://127.0.0.1:${FIXTURE_PORTS.backend}`,
  PUBLIC_UPSTREAM_TIMEOUT_MS: "3000",
  INTERNAL_AUTH_SECRET: "phase29-isolated-only-secret-name",
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${FIXTURE_PORTS.site}`,
  SITE_PROFILE_SLUG: "fixture",
  CLOUDINARY_CLOUD_NAME: "test-cloud",
  // Empty, not unset: a developer's deployment values must not reach fixture builds.
  GOOGLE_SITE_VERIFICATION: "",
  BING_SITE_VERIFICATION: "",
  YANDEX_VERIFICATION: "",
  INDEXNOW_KEY: "",
  PREVIEW_NOINDEX: "",
});
