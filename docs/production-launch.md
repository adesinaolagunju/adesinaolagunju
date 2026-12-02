# Production launch and indexing runbook

**Status: prepared, not launched.** Phase 31 adds owner-controlled checklists and a read-only verification script. It does not deploy, change DNS, rotate credentials, migrate production, send email, submit URLs, or alter production data. Live checks must be run only after the owner has deployed and explicitly authorized verification, and the observed URLs, status codes and timestamps must be recorded in the phase report.

No application route or content model was changed. The canonical origin, production database, provider accounts and search-console properties remain owner-controlled.

## Preconditions

Do not begin verification until all of the following are true:

1. The owner has approved a concrete production deployment, canonical HTTPS origin and separate production database. `PUBLIC_SITE_URL` (Django) and `NEXT_PUBLIC_SITE_URL` (Next.js) must be the same approved origin.
2. DNS and TLS are configured by the owner. The application does **not** contain canonical-host redirect rules; apex/`www`/HTTP-to-HTTPS canonicalization must be verified at the edge.
3. Private environment values are supplied through the provider secret stores. Only names belong in documentation, CI output and reports.
4. A fresh backup exists and its checksum has been verified. `backend/db.sqlite3` is never treated as production data.
5. Only approved, published content exists. No fixture, draft, private, confidential, scheduled-future or synthetic content is counted as production proof.
6. Inherited gates remain open unless their own owners close them: Phase 24B shared-cache invalidation, Phase 25 import/editorial approval, Phase 27 owner security actions, Phase 28 non-certification limits, Phase 29 dependency advisories and Phase 30 staging approval.

## Migration, backup and rollback checklist

Run only against the explicitly identified production target and only with owner approval.

1. From a trusted host with owner-managed credentials injected into the environment, record `python manage.py showmigrations core` and create a custom-format compressed dump with `pg_dump --format=custom --compress=9 --file=<secure-location> "$DATABASE_URL"`, following `docs/backup-restore.md`.
2. Record and verify a separate SHA-256 checksum. Confirm backup retention, encryption and independent access control with the owner.
3. Run `python manage.py makemigrations --check --dry-run --noinput`, `python manage.py check --deploy` and `python manage.py migrate --plan`. Review the plan before any `migrate`.
4. Apply `python manage.py migrate` only after approval. Record the target, exact command, exit code and resulting migration state. Do not point a restore, test or migration command at a database that was not explicitly identified.
5. Retention and cleanup commands are never automatic. `apply_newsletter_retention`, `apply_analytics_retention`, `cleanup_media_orphans`, import commands and provider activation require their own dry runs and explicit operator approval.
6. For rollback, restore the pre-migration dump into a **new** database, verify it, and switch the service to that database. Never overwrite a live database in place. Application-only rollback reverts Vercel to the previous successful deployment and redeploys the prior reviewed Render commit; no implicit Django migration reversal exists.
7. Do not rotate `SECRET_KEY`, `JWT_SIGNING_KEY` or `INTERNAL_AUTH_SECRET` during rollback without a separate plan. Rotating them invalidates sessions and can make stored TOTP secrets unreadable.

## Owner-created superuser and access

- No application code creates production users. Historical reports confirm that no live superuser was created in earlier phases.
- After confirming the production `DATABASE_URL`, the owner may run Django's built-in `python manage.py createsuperuser` manually. Do not create a fixture account on production and do not reveal the password in chat, source or reports.
- `/admin` is the only administrator entry point. Production cookies are host-only, HttpOnly, `Secure` and `SameSite=Lax`; `/admin`, `/api/admin/*` and Studio proxy routes add `noindex, nofollow, noarchive` and `private, no-store`.
- TOTP enrollment is optional but recommended for the single owner account. Setup returns the secret and ten recovery codes exactly once; store them offline and keep at least one unused code. There is no public signup, password reset or self-service recovery path.
- Configure shared cache/edge WAF limits before production. Django's default local-memory cache is per-process and the BFF may present one backend IP for all visitors.
- Keep Django admin APIs reachable only from the BFF network and confirm that the trusted edge overwrites forwarded headers rather than accepting client-supplied values.

## Credential rotation

No credential was rotated, revoked or reproduced by this phase. The owner must decide rotation policy privately before launch and record only the outcome, never values.

Backend/Render names: `SECRET_KEY`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `DATABASE_URL`, `SECURE_HSTS_SECONDS`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD`, `TRUST_X_FORWARDED_PROTO`, `ADMIN_TOTP_ATTEMPT_LIMIT`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `PUBLIC_SITE_URL`, `NEWSLETTER_SITE_URL`, `NEWSLETTER_ENABLED`, `NEWSLETTER_CAMPAIGNS_ENABLED`, `NEWSLETTER_TEST_SEND_ENABLED`, `NEWSLETTER_TEST_RECIPIENTS`, `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS`, `ANALYTICS_ENABLED`, `ANALYTICS_INGEST_SECRET`.

Frontend/Vercel names: `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `INTERNAL_AUTH_SECRET`, `ANALYTICS_INGEST_SECRET`, `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `STUDIO_UPSTREAM_TIMEOUT_MS`, `PUBLIC_CONTACT_EMAIL (deprecated fallback; prefer Studio site settings)`, `PUBLIC_WHATSAPP_NUMBER (deprecated fallback; prefer Studio site settings)`, `NEWSLETTER_ENABLED`, `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS`, `PREVIEW_NOINDEX`.

`CLOUDINARY_CLOUD_NAME` is required for the portrait and other media to render: set it before building and redeploy after changing it. `next.config.ts` derives `NEXT_PUBLIC_MEDIA_CLOUD_NAME` from it. When it is missing, `safeMediaUrl()` drops every image URL and `next/image` rejects the host.

`SECRET_KEY`, `JWT_SIGNING_KEY` and `INTERNAL_AUTH_SECRET` must be independent values of at least 32 characters. Never duplicate a server-only name with a `NEXT_PUBLIC_` prefix. HSTS preload is an owner decision and is off by default.

## Approved content, contact, media and monitoring

### Approved content

- Public visibility requires `status=published`, `approved=true`, `publish_at <= now` and all parent/site/identity privacy gates. Review published profile, site settings, career, portfolio, articles, gallery entries and homepage composition before launch.
- Check article `noindex` flags and canonical overrides. External canonical articles are intentionally excluded from the site's own sitemap. Review confidential flags, consent, private notes and scheduled publication times.
- Public media visibility is independent of CMS draft/consent/rights state; never use a public Cloudinary asset for confidential material.
- Do not publish imported drafts or private biography review drafts as final content. Phase 25 remains open.
- Sitemap/discovery caps remain 5,000 records per type, 100 articles in feeds and 100 curated knowledge entries per type; there is no pagination beyond those bounds.

### Contact delivery

- Verify the Resend domain and sender with the owner, and configure `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL` and `CONTACT_RECEIVER_EMAIL` privately.
- The public form commits the message before notification and uses a stable idempotency key. Provider `accepted`/`sent` is not proof of inbox delivery.
- Send any live contact or newsletter test only with explicit approval and approved recipient data. Do not use production subscriber data as a test fixture.
- Confirm trusted-edge abuse controls for `/api/contact` and `/api/newsletter/*`. The process-local Django cache is not adequate distributed protection.
- Newsletter, campaigns and test sends remain disabled unless the owner separately approves the activation checklist in `docs/newsletter-production-readiness.md`.

### Media access

- Confirm Cloudinary authenticated-delivery restrictions, upload limits and the managed prefix `personal-brand/media/` in the provider account.
- Run the read-only `python manage.py reconcile_media --json` and, with owner-approved provider credentials, `python manage.py reconcile_media --json --check-provider --limit 500` before and after launch. Treat findings as review items; the listing is capped, not a cryptographic comparison.
- Verify that public images use the configured cloud under `res.cloudinary.com/<cloud>/image/upload/**` and that private assets are not referenced by public content. No API key or secret belongs in the frontend.

### Monitoring

- Confirm `GET /api/v1/health/live`, `GET /api/v1/health/ready`, `GET /api/health/live` and `GET /api/health/ready`. Readiness performs a database check and may intentionally return 503; a 503 is not success.
- Configure provider log retention/access control and alert on sustained 5xx or readiness failures. Django logging deliberately keeps database SQL at `WARNING`, logs generic auth outcomes, and does not log request bodies, addresses, tokens or provider responses.
- Review aggregate analytics only through the Studio/privacy surfaces. No third-party analytics provider, cookies or fingerprinting are integrated.
- Field performance, real-device accessibility and inbox placement are not certified by local checks.

## Owner-authorized live verification

Run these only after deployment and explicit authorization. Record exact URLs, status codes, headers and timestamps. Do not paste credentials or private values into the report.

1. Positive canonical preflight: from `frontend/`, set `NEXT_PUBLIC_SITE_URL` to the approved HTTPS origin in build and runtime, then run `npm run preflight:canonical`. The local negative path is expected to fail; a positive result still does not prove DNS ownership.
2. Read-only launch checks: `LAUNCH_SITE_ORIGIN=<approved-origin> npm run verify:launch`. Optional names are `LAUNCH_ALTERNATE_ORIGINS` (comma-separated apex/`www` variants), `LAUNCH_PUBLIC_PATHS` (comma-separated representative approved paths), `LAUNCH_ADMIN_PATH`, `LAUNCH_CHECK_LINKS` and `LAUNCH_TIMEOUT_MS`. The script checks canonical redirects, HTTPS/security headers, robots, the sitemap index and four children, RSS/JSON feeds, representative public HTML, canonical/social metadata, JSON-LD presence, bounded same-origin links and the `/admin` sign-in headers. It never authenticates or writes.
3. Manual browser checks: confirm HTTP-to-HTTPS and apex/`www` redirects; confirm the address bar uses the canonical origin; inspect raw HTML for canonical, Open Graph/Twitter and JSON-LD URLs; compare with schema.org and search-engine validators using public URLs only.
4. Manual layout checks: at 360, 390, 768, 1024 and 1440 px, verify header/footer navigation, mobile menu Escape/focus behavior, public links, skip link, theme toggle, no horizontal overflow and no draft/private content. Capture screenshots only if the owner wants launch evidence; no UX screenshot was captured by this preparation phase.
5. Admin smoke: open `/admin`, confirm the sign-in UI and `noindex`/`no-store` headers, then sign in with the owner-created account. Verify TOTP challenge if enabled, session revocation and sign-out. Do not save credentials in browser automation artifacts.
6. Provider smoke: confirm BFF-to-Django connectivity, Cloudinary delivery, contact delivery and any approved newsletter test using isolated/approved data only.
7. If any check fails, stop and report the exact URL and status. Do not claim that a failed or skipped check passed.

Canonical redirects are not implemented in `next.config.ts` or `vercel.json`; they must be configured and verified at the owner's DNS/edge layer. `robots.txt` directives are advisory and not an authorization boundary.

## Search-console and indexing steps

These are owner actions. No URL was submitted and no indexing or ranking result is claimed by this phase.

1. **Google Search Console:** verify a Domain property for the canonical HTTPS origin, confirm DNS/TLS and that `robots.txt` is production (not preview), submit `https://<canonical-origin>/sitemap.xml`, use URL Inspection on the homepage, profile and representative article/project pages, and request indexing only for approved public URLs. Monitor Coverage/Pages, Core Web Vitals and Security & Manual Actions separately; no ranking guarantee follows.
2. **Bing Webmaster Tools:** verify the site (importing from Google Search Console if the owner chooses), submit the same sitemap index, use URL submission for a small set of approved canonical URLs, and monitor crawl/index reports. Bing's IndexNow support is separate from sitemap submission.
3. **IndexNow:** no key file, endpoint or automatic submission is implemented in this repository. If the owner provisions an approved key file at the canonical host and confirms provider support, submit only changed, approved public URLs through the provider's IndexNow flow. Never invent a key or claim automatic ingestion.
4. **Social profile backlinks:** update owner-controlled social profiles to the approved canonical URLs, confirm `same_as` links come only from published approved identity data, and share canonical article/project/gallery URLs from those profiles. Keep `rel="noopener noreferrer"` on external links.
5. **Indexing requests:** request indexing through Search Console/Bing where available and wait for provider confirmation. A request is not a guarantee of crawl, inclusion, rich-result eligibility or ranking.
6. **Crawler policy:** the owner must decide whether to keep the current wildcard crawl policy or disallow `GPTBot`, `ClaudeBot` and `Google-Extended` in addition to the existing search-bot allowances. `llms.txt` is an optional convention, not a promise of AI ingestion, citation or training behavior.

## Limitations

- No live URL was checked, no deploy was made, no DNS/TLS was changed and no search-engine property was accessed in Phase 31.
- Canonical redirects, provider health, real HTTPS behavior, inbox placement, real Cloudinary delivery, production migration state and restored backups remain owner-verified.
- The launch script is a bounded smoke check, not a complete route inventory, schema.org semantic validator, WAF test, load test, browser rendering test or security audit.
- The sitemap page segment does not fully enumerate every identity subpage or article taxonomy page. Feeds and curated knowledge are capped.
- No default approved social image is implemented; Open Graph/Twitter images appear only where approved public-ready media exists.
- Localhost fallbacks in metadata remain guarded by deployment preflight, not by production startup alone.
- No claim is made about AI indexing, AI citations, search ranking, rich results, crawler compliance, WCAG certification or field Core Web Vitals.
- Inherited gates listed in the preconditions remain open and are not closed by this runbook.

## Rollback

See `docs/deployment-staging.md` and `docs/backup-restore.md`. Revert the application deployment first if the failure is code/configuration-only. For schema failure, restore into a new database and switch traffic only after verification. DNS, canonical origin, HSTS preload, search-console property changes and provider account changes require separate owner-approved rollback. Do not rotate signing/internal secrets during rollback without an owner plan.
