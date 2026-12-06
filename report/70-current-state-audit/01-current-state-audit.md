# 01 — Current-state audit: personal brand site (read-only)

- Date: 2026-12-06
- Scope: whole monorepo (`backend/`, `frontend/`, `render.yaml`, `frontend/vercel.json`, `.github/workflows/ci.yml`, `docs/` listing).
- Mode: READ-ONLY. No source file, config, database, migration, install, server or test run was performed. The only file written is this report.
- Not opened on purpose: `backend/db.sqlite3`, `backend/.env`, `frontend/.env.local` (env files exist; only `.env.example` variable **names** were read, never values). Skipped: `node_modules`, `.next`, `venv`, `__pycache__`, build output, lock files, migrations (counted only).
- Not run: unit tests, e2e tests, builds, lint, live HTTP requests. Statements about runtime behaviour are marked as code-inferred where needed.
- Citation style: `path:line` where a line was read; `path` alone where the whole file or a named function was read.

---

## 1. Executive summary

- **What it is:** a single-owner personal brand website. Django 6.1 API with one custom app (`backend/core`) plus a Next.js 16 App Router frontend (`frontend/`). Public pages are server-rendered per request from the API. A superuser-only Studio lives under `/admin`.
- **Size:** 57 concrete models (`backend/core/models.py`, plus 7 abstract bases and 13 manager/queryset classes). 35 public and 74 admin URL patterns (`backend/core/urls.py`). 27 migrations. 39 backend `test_*.py` modules. 34 public `page.tsx` routes. 28 Studio `page.tsx` routes. 22 Next route handlers under `app/api`, plus 6 feed/sitemap/llms handlers and `robots.ts`.
- **Visibility is a multi-condition gate.** Content is public only when `status='published'`, `approved=True`, `publish_at <= now`, the parent profile is published/approved/due, and site settings are published/approved/due. Child rows also check flags such as `is_private`, `is_confidential`, `consent`, and asset visibility. It is implemented as manager querysets (`backend/core/models.py:153-182`, `575-621`, `839-855`, `998-1001`).
- **Top friction source 1: duplicated concepts.** `/writing` and `/articles` are two public APIs and two page sets over the same `Article` model. The Studio also splits profile content across six screens and five "professional/editorial" screens.
- **Top friction source 2: newsletter over-build.** 13 newsletter tables and 21 newsletter endpoints (14 admin + 7 public) for a feature that is disabled by default (`backend/config/settings.py:188`).
- **Top friction source 3: revision and audit machinery on every write.** `revision`/`expected_revision`, `ContentAudit`, `ArticleRevision`, and `PublicationInvalidationEvent`. The invalidation table is written on every relevant save, but nothing consumes it (only a count command reads it).
- **Top friction source 4: media visibility is immutable after upload and defaults to private.** `backend/core/media_views.py:44-52` defaults to `private`, `:63-65` rejects visibility changes, and no endpoint in `backend/core/urls.py` changes it. A photo uploaded as private can never appear publicly; it must be deleted and re-uploaded. The UI text promises a "separate, explicit, confirmed" action that does not exist (`frontend/components/admin/media-library.tsx:206`).
- **Top friction source 5: silent hiding.** An article can be `published` and `approved` with no `publish_at` and is accepted, then silently hidden. `Article.clean()` does not check it (`backend/core/models.py:895-909`). Only identity sections are guarded (`backend/core/identity_views.py:59-62`).
- **Top SEO problem 1 (critical): transient backend failure becomes 404 + `noindex`.** Articles, case studies and gallery photos return HTTP 404 and `robots: noindex` metadata when the API call fails or times out (`frontend/components/public/article-pages.tsx:72`, `frontend/components/public/portfolio-pages.tsx:88`, `frontend/app/(public)/gallery/[slug]/page.tsx`). The default upstream timeout is 3 s (`frontend/lib/upstream-timeout.ts`).
- **Top SEO problem 2: soft-200 "not available" fallbacks.** Home, about/profile, portfolio, writing, knowledge and the identity pages return HTTP 200 with "not available right now" text and default metadata (`frontend/app/(public)/page.tsx:19`, `frontend/components/public/identity-page.tsx:63`, `frontend/app/(public)/knowledge/page.tsx:13`).
- **Top SEO problem 3: thin metadata and assets.** Root title is "Personal website" and description "A personal website." (`frontend/app/layout.tsx:18-21`). There is no default OG image, no icons beyond `app/favicon.ico`, no manifest, no `theme-color`, no feed `<link rel="alternate">`, no `dateModified`, and `frontend/public/` is empty.
- **Top SEO problem 4: the public resume is blocked and noindexed.** "Download approved PDF" links to `/api/resume/<slug>` (`frontend/components/public/career-pages.tsx:94`). `robots.ts` disallows `/api/`, and `next.config.ts` sends `X-Robots-Tag: noindex, nofollow, noarchive` for `/api/resume/:path*`.
- **Top SEO problem 5: orphaned and duplicate pages.** `/journey`, `/vision`, `/philosophy` and `/my-story` are not in the navigation or footer. The `work` nav key has no route (`frontend/lib/public-site.ts:15`), and the backend never emits it. There are no 301 redirects for slug changes (`frontend/next.config.ts` has no `redirects()`).
- **Robots policy is permissive.** `robots.ts` allows everything for `*` except `/admin`, `/api/`, `/newsletter`. Every AI and search bot not named in the file is therefore allowed. No middleware, user-agent filter, bot wall, cookie wall or public-read throttle was found.

---

## 2. Tech stack and project structure

### 2.1 Stack

| Area | Technology | Evidence |
|---|---|---|
| Backend framework | Django 6.1.3 | `backend/requirements.txt` |
| API | Django REST Framework `>=3.18,<4`; drf-spectacular `>=0.30,<1` (schema at `/api/v1/schema`) | `backend/requirements.txt`; `backend/core/urls.py` |
| Python | 3.14.4 (blueprint) | `render.yaml` (`PYTHON_VERSION`) |
| App server | gunicorn `>=23,<28`, 2 workers, 60 s timeout | `render.yaml` `startCommand` |
| Static files | whitenoise `>=6.11,<7` | `backend/requirements.txt`; `backend/config/settings.py` middleware |
| Database | PostgreSQL only (`DATABASE_URL` required; psycopg 3.3, dj-database-url) | `backend/config/settings.py:154-156` |
| Auth | Custom JWT (PyJWT HS256), custom TOTP, recovery codes, `cryptography` for encrypted TOTP secret | `backend/core/authentication.py`, `backend/core/totp.py`, `backend/requirements.txt` |
| Media storage | Cloudinary (`cloudinary>=1.47`); Pillow 13 for normalisation | `backend/core/media_services.py` |
| Email | Resend HTTPS API via `urllib` (contact + newsletter) | `backend/core/contact_views.py:84`, `backend/core/newsletter_provider.py:28` |
| Frontend framework | Next.js 16.4.6, App Router (`app/`), React 19.3.0, TypeScript ^5 | `frontend/package.json`; `frontend/app/` |
| Styling | Tailwind CSS 4.3.3 (`@tailwindcss/turbopack`) plus hand-written CSS in `app/globals.css` (`ds-*`, `public-*`, `studio-*` classes). No CSS Modules. | `frontend/package.json`; `frontend/app/globals.css:1`, `:28` |
| UI library | None. Custom primitives in `components/design-system/`. `motion` ^14.14 and `highlight.js` ^11.12 are dependencies. | `frontend/package.json` |
| Rich-text editor | Tiptap 3.35.1 (starter-kit, image, link, table, task list, youtube, underline, placeholder, character-count). Backend renders Tiptap JSON to HTML and plain text. | `frontend/package.json`; `backend/core/rich_text.py` (`render_tiptap`) |
| Fonts | `next/font/google` Geist + Geist Mono; `@fontsource-variable` Inter, Montserrat, Playfair Display | `frontend/app/layout.tsx` |
| Form / state libraries | None found (no react-hook-form, zod, redux, zustand in `package.json`). Plain `useState`. | `frontend/package.json` |
| Tests | Django `TestCase`; Vitest 3.2.7 + Testing Library + jsdom; Playwright 1.65.1 | `backend/tests/`; `frontend/vitest.config.mts`; `frontend/playwright.config.ts` |
| Lint / types | ESLint 9 + `eslint-config-next` 16.4.6; `openapi-typescript` 7.13 generates `lib/schema.generated.ts` | `frontend/package.json` |
| Analytics | First-party only: `AnalyticsDaily` aggregate table; beacon posts to `/api/analytics`. No third-party analytics script found. | `backend/core/analytics.py`; `frontend/components/public/analytics-beacon.tsx:10` |

### 2.2 Folder tree (2–3 levels, purpose)

```
backend/
  config/            Django project: settings.py, urls.py (root), wsgi.py, asgi.py, test settings
  core/              THE app: models, *_views.py, *_services.py, serializers, management commands, migrations/
    management/commands/   11 commands (media reconcile, newsletter outbox/campaigns, credential import, retention...)
    migrations/          27 migration files
  tests/             39 test_*.py modules + integration_auth.py, integration_bff.py, restore_drill.py
  staticfiles/       collectstatic output (generated; committed-looking but git-ignored in .gitignore)
  venv/              local virtualenv (git-ignored)
  manage.py, requirements.txt, requirements-dev.txt, .coveragerc, .coverage (artifact)
frontend/
  app/               App Router routes
    (public)/        34 public pages (+ error.tsx)
    (admin)/admin/   Studio (28 pages) + layouts
    api/             22 route handlers (BFF proxies to Django)
    sitemap.xml/, sitemaps/[name]/, feed.xml/, feed.json/, llms.txt/, llms-full.txt/  SEO/discovery handlers
    robots.ts, layout.tsx, not-found.tsx, globals.css, favicon.ico
  components/
    public/          public UI (shell, navigation, homepage, identity, career, portfolio, writing, gallery, newsletter, contact)
    admin/           Studio editors and lists (career, portfolio, writing, gallery, professional, editorial, media library, newsletter)
    design-system/   primitives.tsx, interactive.tsx
    shared/          use-document-title.ts
  lib/               data access per domain (public-*.ts), SEO (seo.ts), discovery, BFF helpers (studio-*.ts, admin-auth.ts)
  scripts/           capture-*.mjs (screenshot), verify-seo-html.mjs, verify-production-launch.mjs, check-canonical-origin.mjs
  tests/             unit/ (8 files incl. 2 helpers), e2e/ (7 specs + helpers + fixture backend)
  public/            EMPTY directory (no robots.txt, icons, OG image, manifest)
  next.config.ts, vercel.json, package.json, playwright.config.ts, vitest.config.mts, tsconfig.json, eslint.config.mjs
  .env.example       variable names only were read (see §2.4)
  .env.local         exists; not opened
render.yaml          Render Blueprint for the backend (staging)
.github/workflows/ci.yml   backend + frontend CI jobs
docs/                26 Markdown docs (architecture, seo-production, discovery-feeds, newsletter-production-readiness, etc.)
report/              prior phase reports (70, 71 ...) and assets
```

### 2.3 How to run locally (as found in code)

- **Backend:** `backend/requirements.txt` + `backend/manage.py`. Requires `DATABASE_URL` (PostgreSQL); the app raises `ImproperlyConfigured` without it (`backend/config/settings.py:154-156`). Secrets and tunables are env vars (names in `backend/.env.example`). Default local backend URL used by the frontend is `http://localhost:8001` (`frontend/next.config.ts`, `frontend/lib/upstream-timeout.ts`).
- **Frontend:** `frontend/package.json` scripts: `dev` (`next dev`), `build`, `start`, `lint`, `typecheck`, `test:unit` (vitest), `test:e2e` (playwright), `preflight:canonical` (`scripts/check-canonical-origin.mjs`), `verify:launch`.
- `frontend/README.md` exists but was **not opened**; it may document additional steps.

### 2.4 Environment variable NAMES (from `.env.example` files only)

- Frontend: `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, `INTERNAL_AUTH_SECRET`, `AUTH_UPSTREAM_TIMEOUT_MS`, `STUDIO_UPSTREAM_TIMEOUT_MS`, `PUBLIC_UPSTREAM_TIMEOUT_MS`, `PUBLIC_BACKEND_URL`, `NEWSLETTER_ENABLED`, `NEWSLETTER_PRIVACY_URL`, `NEWSLETTER_PRIVACY_POLICY_VERSION`, `NEWSLETTER_SENDER_NAME`, `NEWSLETTER_MAILING_ADDRESS`, `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_MEDIA_CLOUD_NAME`, `SITE_PROFILE_SLUG`, `ANALYTICS_INGEST_SECRET`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_WHATSAPP_NUMBER`, `PREVIEW_NOINDEX`.
- Backend: `SECRET_KEY`, `DATABASE_URL`, `CLOUDINARY_*` (3), `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `TEST_DATABASE_NAME`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`, `SECURE_HSTS_*` (3), `TRUST_X_FORWARDED_PROTO`, `ADMIN_TOTP_ATTEMPT_LIMIT`, `NEWSLETTER_*` (about 30 tunables), `PUBLIC_SITE_URL`, `ANALYTICS_ENABLED`, `ANALYTICS_INGEST_SECRET`, `ANALYTICS_RETENTION_DAYS`, `ANALYTICS_AUDIT_RETENTION_DAYS`.
- Note: `ADMIN_ACCESS_TOKEN_MINUTES`, `ADMIN_REFRESH_TOKEN_DAYS`, `ADMIN_SESSION_DAYS` are read in `backend/config/settings.py:257-261` but are **not** in `backend/.env.example`.

### 2.5 Deployment and hosting

- **Backend — Render** (`render.yaml`): one Python web service `portfolio-api-staging`, `rootDir: backend`, **`plan: free`**, region `oregon`, `autoDeployTrigger: "off"`. Build: pip install + `collectstatic`. Start: gunicorn 2 workers, 60 s timeout. Health check `/api/v1/health/ready`. Security values: `DEBUG=False`, HSTS 1 year with subdomains, `TRUST_X_FORWARDED_PROTO=True`.
- **Frontend — Vercel** (`frontend/vercel.json`): framework `nextjs`, `npm ci`, build `npm run preflight:canonical && npm run build`. No `redirects`, `headers`, `rewrites` or firewall config in the file.
- **Not found in repo:** Dockerfile, docker-compose, nginx config, Cloudflare config, WAF/bot rules, edge rate limits, `robots.txt` on the backend host, `middleware.ts` / `proxy.ts` in the frontend.
- **CI** (`.github/workflows/ci.yml`): backend job (Django checks, `manage.py check --deploy`, full suite with coverage on disposable PostgreSQL); frontend job (`lint`, `typecheck`, `test:unit:coverage`, `build`, Playwright install, `test:e2e`).
- **Things that affect crawlers at the hosting layer:**
  - Free Render plan: a cold or idle backend can respond slowly. The frontend waits at most 3 s by default (see §7.2). Free-plan sleep behaviour is provider policy, not verified here.
  - HSTS: backend always sends it when not `DEBUG` (`backend/config/settings.py:81-83`); the frontend sends it only in production (`frontend/next.config.ts`, `Strict-Transport-Security` inside `headers()` unless `isDev`).
  - `PREVIEW_NOINDEX` or `VERCEL_ENV=preview` forces `noindex` and `Disallow: /` (`frontend/app/robots.ts`, `frontend/next.config.ts`).

---

## 3. Backend (Django)

### 3.1 Django apps

| App | Purpose | Concrete models | Path |
|---|---|---|---|
| `core` | The whole product: profile/identity/career/portfolio/writing/gallery/professional/editorial content, contact, newsletter, media, analytics, admin auth, audit | 57 | `backend/core/` |
| `config` (project, not an app) | Settings, root URLconf, WSGI/ASGI | 0 | `backend/config/` |
| Django built-ins in `INSTALLED_APPS` | `admin` (URLs only in `DEBUG`, `backend/config/urls.py`), `auth`, `contenttypes`, `sessions`, `messages`, `staticfiles`, `rest_framework`, `drf_spectacular` | (built-in tables not counted) | `backend/config/settings.py:93-103` |

### 3.2 Model table (every concrete model in `core`)

Field counts were produced by an AST pass over `backend/core/models.py` (no Django import). "Own" = fields declared on the class; "Total" = own + inherited from abstract bases (`Publication` adds 7: status, approved, publish_at, revision, owner, created_at, updated_at; `Timestamped` adds 2; `Slugged` adds 1; `CareerDates` adds 8; `ArticleTaxonomy`, `GalleryTaxonomy` and `ProfessionalContent` inherit `Publication`). Auto `id` excluded.

Publishing workflow = has `status`/`approved`/`publish_at`/`revision` (i.e. inherits `Publication`). SEO = fields relevant to search (`meta_title`, `meta_description`, `canonical_url`, `noindex`, `alt`, `slug`).

| App | Model | Own / Total fields | Key relationships | Publishing workflow? | SEO fields? | Notes |
|---|---|---|---|---|---|---|
| core | AdminSession | 6 / 6 | FK user | No | No | Server-side session for admin JWT (`models.py:107`) |
| core | AdminTwoFactor | 6 / 6 | OneToOne user | No | No | Encrypted TOTP secret (`models.py:119`) |
| core | AdminRecoveryCode | 4 / 4 | FK two_factor | No | No | Hashed one-time codes (`models.py:133`) |
| core | PublicationInvalidationEvent | 16 / 16 | none | No | No | Write-only outbox; no consumer (`models.py:234`) |
| core | SiteProfile | 3 / 11 | (base of most content) | Yes | Slug only | Single-profile policy now enforced in API (see §3.5) (`models.py:266`) |
| core | SiteSettings | 9 / 16 | OneToOne profile | Yes | No | Controls social links, resume, contact display (`models.py:272`) |
| core | SocialLink | 4 / 12 | FK profile | Yes | Slug | (`models.py:285`) |
| core | ProfileSlug | 3 / 3 | FK profile | No | Slug history | Reserves old slugs; no redirect uses it (`models.py:293`) |
| core | ContentAudit | 6 / 8 | FK actor (user), FK profile | No | No | Mutation audit (`models.py:299`) |
| core | MediaAsset | 16 / 18 | FK owner | No (`visibility`, `upload_status`, `revision`) | `alt` (required) | Cloudinary public_id is random hex (`models.py:308`) |
| core | MediaUsage | 4 / 6 | FK asset; generic `content_type`/`object_id` | No | No | Usage counting (`models.py:336`) |
| core | IdentitySection | 12 / 19 | FK profile | Yes | No | Biography/chapters/milestones; `is_private` (`models.py:348`) |
| core | CareerOrganization | 5 / 12 | FK profile | Yes | No | Visible only via linked public items (see §6) (`models.py:403`) |
| core | Education | 11 / 26 | FK profile, FK organization | Yes | No | Precision-aware dates (`models.py:426`) |
| core | Experience | 14 / 29 | FK profile, FK organization, M2M Skill | Yes | No | `is_confidential`, redaction (`models.py:453`) |
| core | SkillGroup | 5 / 12 | FK profile | Yes | No | (`models.py:483`) |
| core | Skill | 7 / 14 | FK profile, FK group | Yes | No | (`models.py:501`) |
| core | Credential | 21 / 28 | FK profile, FK organization, M2M Skill | Yes | No | `verification_status`, `verified_url` (`models.py:523`) |
| core | Technology | 4 / 11 | FK profile | Yes | No | Portfolio tech taxonomy (`models.py:623`) |
| core | Project | 20 / 35 | FK profile, M2M Technology | Yes | No | Case study; `is_confidential`, `classification` (`models.py:643`) |
| core | ProjectSection | 6 / 13 | FK project | Yes | No | (`models.py:700`) |
| core | ProjectMetric | 6 / 8 | FK project | No (parent-gated) | No | `claim_approved` requires evidence (`models.py:729`, `742-747`) |
| core | ProjectLink | 6 / 8 | FK project | No (parent-gated) | No | `is_public` (`models.py:750`) |
| core | ProjectMedia | 6 / 8 | FK project, FK asset | No (parent-gated) | No | `is_confidential` (`models.py:773`) |
| core | Category | 1 / 12 | FK profile | Yes | Slug | Article category (`models.py:825`) |
| core | Tag | 1 / 12 | FK profile | Yes | Slug | Article tag (`models.py:832`) |
| core | Article | 22 / 29 | FK profile, FK category, M2M tags, FK author (user), FK cover (asset) | Yes | **meta_title, meta_description, canonical_url, noindex**, slug | Only model with meta fields (`models.py:857-878`); no `publish_at` check in `clean()` (`895-909`) |
| core | ArticleRevision | 25 / 27 | FK article, FK actor, FK author, FK cover | No | copies of meta fields | Unique `(article, revision)` (`models.py:910`, `939`) |
| core | Reference | 7 / 9 | FK article | No (`is_public`) | No | Public only if `is_public` (`models.py:945`) |
| core | Album | 0 / 11 | (GalleryTaxonomy) | Yes | Slug | (`models.py:983`) |
| core | GalleryCategory | 0 / 11 | (GalleryTaxonomy) | Yes | Slug | (`models.py:988`) |
| core | GalleryTag | 0 / 11 | (GalleryTaxonomy) | Yes | Slug | (`models.py:993`) |
| core | GalleryEntry | 19 / 26 | FK profile, FK asset, FK album, FK category, M2M tags | Yes | `alt` (required), caption, story | `consent` required to publish (`models.py:1030-1041`); asset must be public and ready (`:998-1001`) |
| core | Initiative | 0 / 23 | (ProfessionalContent) | Yes | Slug | Rights flags + image/attachment FKs (`models.py:1043`, `1083`) |
| core | Programme | 5 / 28 | FK initiative | Yes | Slug | (`models.py:1088`) |
| core | TeachingResource | 1 / 24 | FK programme | Yes | Slug | (`models.py:1106`) |
| core | SpeakingEvent | 1 / 24 | none | Yes | Slug | (`models.py:1118`) |
| core | MediaAppearance | 1 / 24 | none | Yes | Slug | (`models.py:1125`) |
| core | Influence | 10 / 17 | FK profile | Yes | Slug | Editorial (`models.py:1132`) |
| core | Service | 9 / 16 | FK profile | Yes | Slug | Editorial (`models.py:1157`) |
| core | ContactMessage | 12 / 14 | none | No (own `status`, `delivery_state`) | No | Consent required; honeypot field is not stored (`models.py:1181`) |
| core | NewsletterSubscriber | 6 / 8 | none | No (own `status`) | No | (`models.py:1197`) |
| core | NewsletterToken | 6 / 6 | FK subscriber | No | No | Hashed token (`models.py:1214`) |
| core | NewsletterSuppression | 2 / 4 | none | No | No | (`models.py:1223`) |
| core | NewsletterCampaign | 10 / 12 | none | No (own `status`) | `cover_alt` | (`models.py:1231`) |
| core | NewsletterDelivery | 13 / 15 | FK campaign, FK subscriber | No | No | (`models.py:1247`) |
| core | NewsletterDeliveryAttempt | 9 / 9 | FK delivery | No | No | (`models.py:1273`) |
| core | NewsletterRateBucket | 3 / 3 | none | No | No | DB-backed rate limit (`models.py:1294`) |
| core | NewsletterCooldown | 2 / 2 | none | No | No | (`models.py:1300`) |
| core | NewsletterConsentEvent | 4 / 4 | FK subscriber | No | No | (`models.py:1309`) |
| core | NewsletterAdminAudit | 3 / 3 | FK actor | No | No | (`models.py:1316`) |
| core | NewsletterTestDelivery | 14 / 14 | FK campaign | No | No | (`models.py:1322`) |
| core | NewsletterOutboxMessage | 16 / 18 | FK subscriber | No | No | (`models.py:1345`) |
| core | NewsletterOutboxAttempt | 9 / 9 | FK message | No | No | (`models.py:1376`) |
| core | AnalyticsDaily | 4 / 4 | none | No | No | Aggregate counts (`models.py:1396`) |
| core | AdminAuditEvent | 7 / 7 | FK actor | No | No | (`models.py:1412`) |
| core | PrivacySettings | 6 / 6 | FK updated_by | No | No | Singleton-style (`models.py:1430`) |

Abstract bases (not tables): `CareerDates` (`:79`), `Timestamped` (`:145`), `Publication` (`:183`), `Slugged` (`:259`), `ArticleTaxonomy` (`:801`), `GalleryTaxonomy` (`:972`), `ProfessionalContent` (`:1043`). Managers/querysets (13): `PublicQuerySet` (`:153`) and the managers at `:158-182`, `:589-621`, `:852-855`, `:998-1001`.

### 3.3 Publishing and visibility logic (as implemented)

1. **Base rule.** `PublicQuerySet.visible()` = `status='published' AND approved=True AND publish_at <= now` (`backend/core/models.py:153-156`). `PublishedManager` applies it (`:158-161`).
2. **Parent-profile rule.** `ChildPublishedManager` adds `profile__status='published'`, `profile__approved=True`, `profile__publish_at <= now` (`:163-168`). Most child content uses this.
3. **Social links.** `SocialPublishedManager` also requires the site settings row to be published/approved/due and `show_social_links=True` (`:170-176`).
4. **Identity.** `IdentityPublicManager` adds `is_private=False` (`:178-181`).
5. **Career.** `CareerOrganization`, `Education`, `Experience`, `Credential` etc. use the child manager; `Experience` public also excludes `is_confidential` (see `backend/core/seo_views.py` usage, `backend/core/models.py` managers).
6. **Portfolio.** `visible_project_filter()` (`:575-587`) requires project status/approved/due, `is_confidential=False`, and the same profile conditions. `ProjectPublicManager` adds `is_confidential=False` (`:589-591`). `ProjectMetricPublicManager` requires `claim_approved=True` (`:606-607`). `ProjectLinkPublicManager` requires `is_public=True` (`:610-612`). `ProjectMediaPublicManager` requires not confidential, asset `visibility=public`, `upload_status=ready`, `resource_type=image` (`:614-622`).
7. **Writing.** `visible_article_filter()` (`:839-850`) adds the same parent-profile conditions. `ReferencePublicManager` requires `is_public=True` (`:852-855`). Feeds and sitemap also filter `noindex=False` (`backend/core/knowledge_views.py`, `backend/core/seo_views.py`).
8. **Gallery.** `GalleryPublicManager` = child manager + `consent=True` + asset `visibility='public'` + `upload_status='ready'` + `resource_type='image'` (`:998-1001`).
9. **Site-settings gate for endpoints.** Several public endpoints also require a public `SiteSettings` row: `PublicSiteIdentityView` (`backend/core/content_views.py:111-116`), `PublicIdentityView` (`backend/core/identity_views.py:70-80`), `PublicDiscoveryView` (`backend/core/knowledge_views.py:33-39`), `PublicStructuredIdentityView` (`backend/core/seo_views.py:25-35`).
10. **Save-time side effect.** `Publication.save()` writes a `PublicationInvalidationEvent` when a row was or becomes "relevant" (published + approved + due + not private/confidential/consent-missing + public media) (`backend/core/models.py:200-232`). Docstring states bulk updates and raw SQL are not covered.
11. **Publish-time validation that exists:**
    - Identity: `validate_publish_state()` rejects published+approved without `publish_at` (`backend/core/identity_views.py:59-62`, called at `:120`, `:155`).
    - Gallery: `GalleryEntry.clean()` requires consent when published+approved (`backend/core/models.py:1039-1040`).
    - Metrics: approved claim requires evidence note (`:746-747`).
    - Professional content: image/attachment must be ready raster images (`:1077-1079`).
    - Gallery batch publish sets `status='published'`, `approved=True`, `publish_at=now` (`backend/core/gallery_views.py:318-335`).
12. **Publish-time validation that is missing:** `Article.clean()` checks title, slug and canonical URL but **not** `publish_at` (`backend/core/models.py:895-909`).

### 3.4 Revision and conflict mechanism

- Every `Publication` has `revision` (default 1; `backend/core/models.py:192`). `MediaAsset` has its own `revision` (`:328`).
- Updates go through `update_profile()` and `update_related()` (`backend/core/content_services.py`, roughly lines 52-82 and 84-100). They compare `expected_revision`, raise `RevisionConflict` on mismatch, increment `revision`, `full_clean()`, save, and write `ContentAudit`.
- Views map `RevisionConflict` to `Conflict` (HTTP 409, `backend/core/errors.py:8-12`). The error handler keeps `conflict` and `delete_blocked` messages (`backend/core/errors.py`, `exception_handler`).
- Deletes require `expected_revision` as well; `DELETE` archives by default and deletes permanently only with `permanent: true` and `confirm: true` (`backend/core/delete_services.py`, used by `content_views.py` and others).
- Article history is a separate table: `ArticleRevision` with unique `(article, revision)` (`backend/core/models.py:910-939`), exposed through `/writing/articles/<pk>/revisions` and `/restore`.
- Frontend uses the 409 to show "This item changed elsewhere or the slug is unavailable. Reload before retrying." (`frontend/components/admin/career-editor.tsx`).

### 3.5 Endpoints

Source: `backend/core/urls.py` (`public_patterns` at the top, `admin_patterns` below) plus the view classes. Methods were read from each class's method definitions (AST pass). All admin endpoints are `ProtectedView` (JWT + superuser + internal secret).

**Root / health / schema (3):**

| Method | URL | View | Public/admin | Purpose |
|---|---|---|---|---|
| GET | `/api/v1/health/live` | `LiveView` (`core/views.py`) | public | Liveness |
| GET | `/api/v1/health/ready` | `ReadyView` (`core/views.py`) | public | Readiness (health check) |
| GET | `/api/v1/schema` | `SpectacularJSONAPIView` | public | OpenAPI JSON (admin paths excluded by `exclude=True`) |

**Public (35 patterns, `/api/v1/public/...`):**

| Method | URL | View | Purpose |
|---|---|---|---|
| GET | `/profiles` | `ProfileList` (`content_views.py:29`) | Public profile list (used for bio fallback) |
| GET | `/profiles/<slug>` | `ProfileDetail` (`content_views.py:47`) | Public profile detail |
| GET | `/site-settings/<slug>` | `PublicSiteIdentityView` (`content_views.py:111`) | Navigation, social links, contact display, media |
| GET | `/identity/<slug>` | `PublicIdentityView` (`identity_views.py:70`) | Biography sections, portrait |
| GET | `/career/<slug>` | `PublicCareerView` (`career_views.py:78`) | Experience/education/skills/credentials |
| GET | `/resume/<slug>` | `PublicResumeView` (`career_views.py:90`) | Resume data |
| GET | `/resume/<slug>/pdf` | `PublicResumePdfView` (`career_views.py:175`) | Approved PDF |
| GET | `/portfolio` | `PublicPortfolioView` (`portfolio_views.py:49`) | Case-study list |
| GET | `/portfolio/<slug>` | `PublicProjectView` (`portfolio_views.py:82`) | Case-study detail |
| GET | `/writing` | `PublicWritingView` (`article_views.py:87`) | Article list (writing) |
| GET | `/writing/taxonomy` | `PublicWritingTaxonomyView` (`article_views.py:68`) | Categories/tags |
| GET | `/writing/<slug>` | `PublicArticleView` (`article_views.py:123`) | Article detail (writing) |
| GET | `/articles` | `PublicReadingListView` (`article_views.py:134`) | Article list (reading) — **duplicate of `/writing`** |
| GET | `/articles/category/<slug>` | `PublicReadingCategoryView` (`article_views.py:170`) | Category list |
| GET | `/articles/tag/<slug>` | `PublicReadingTagView` (`article_views.py:176`) | Tag list |
| GET | `/articles/<slug>` | `PublicReadingDetailView` (`article_views.py:182`) | Article detail (reading) |
| GET | `/gallery` | `PublicGalleryView` (`gallery_views.py:106`) | Gallery list |
| GET | `/gallery/<slug>` | `PublicGalleryDetailView` (`gallery_views.py:132`) | Photo detail |
| GET | `/professional/<kind>` | `PublicProfessionalList` (`professional_views.py:56`) | Initiatives/programmes/teaching/speaking/media |
| GET | `/influences` | `PublicInfluenceView` (`influences_views.py:58`) | Influences |
| GET | `/services` | `PublicServiceView` (`influences_views.py:67`) | Services |
| GET | `/homepage` | `PublicHomepageView` (`home_views.py:60`) | Homepage aggregate |
| GET | `/search` | `PublicSearchView` (`search_views.py:34`) | Search (no throttle; `noindex` headers) |
| GET | `/structured-identity/<slug>` | `PublicStructuredIdentityView` (`seo_views.py:25`) | JSON-LD source data |
| GET | `/discovery/<slug>` | `PublicDiscoveryView` (`knowledge_views.py:33`) | Sitemap/feed/llms source (503 if `PUBLIC_SITE_URL` unset) |
| POST | `/contact` | `ContactSubmitView` (`contact_views.py:99`) | Contact submission (5/hour per IP) |
| GET | `/newsletter/status` | `NewsletterStatusView` | Newsletter status |
| POST | `/newsletter/subscribe` | `SubscribeView` | Subscribe |
| POST | `/newsletter/confirm` | `NewsletterTokenView` (purpose=confirm) | Confirm subscription |
| POST | `/newsletter/unsubscribe` | `NewsletterTokenView` (purpose=unsubscribe) | Unsubscribe |
| POST | `/newsletter/replacement` | `NewsletterReplacementView` | New confirmation link |
| POST | `/newsletter/resend` | `NewsletterResendView` | Resend confirmation |
| GET, POST | `/newsletter/one-click/<token>` | `NewsletterOneClickView` | One-click action |
| POST | `/analytics/event` | `AnalyticsIngestView` | Aggregate page-view ingest (secret-gated, `AnalyticsIngestOnly`) |
| GET | `/privacy` | `PublicPrivacyView` (`analytics_views.py:67`) | Public privacy settings |

**Admin (74 patterns, `/api/v1/admin/...`):**

| Method(s) | URL | View | Purpose |
|---|---|---|---|
| POST | `/auth/login` | `LoginView` (`auth_views.py:121`) | Password + optional TOTP (10/min throttle) |
| POST | `/auth/refresh` | `RefreshView` | Rotate access token |
| POST | `/auth/logout` | `LogoutView` | End session |
| GET | `/auth/me` | `MeView` | Current user |
| POST | `/auth/revoke-all` | `RevokeAllView` | Revoke all sessions |
| GET | `/auth/security` | `SecurityOverviewView` | Sessions, 2FA state, recovery count |
| POST | `/auth/sessions/revoke` | `SessionRevokeView` | Revoke one session |
| POST | `/auth/two-factor/setup` | `TwoFactorSetupView` | Begin TOTP enrolment |
| POST | `/auth/two-factor/enable` | `TwoFactorEnableView` | Confirm TOTP |
| POST | `/auth/two-factor/disable` | `TwoFactorDisableView` | Disable TOTP |
| POST | `/auth/two-factor/recovery-codes` | `TwoFactorRecoveryCodesView` | Regenerate recovery codes |
| GET, PATCH | `/profiles/<pk>` | `ProfileAdminView` (`content_views.py:398`) | Profile detail/edit; `?view=preview` for preview payload |
| GET | `/profiles/<pk>/readiness` | `ProfileReadinessView` (`content_views.py:477`) | Publishing readiness |
| POST | `/profiles/<pk>/publish-together` | `ProfilePublishTogetherView` (`content_views.py:450`) | Publish profile + settings atomically |
| POST | `/profiles/<pk>/portrait` | `IdentityPortraitView` | Set portrait |
| GET, POST | `/profiles/<pk>/settings` | `IdentitySettingsView` | Site settings |
| GET, POST | `/profiles` | `StudioProfilesView` (`content_views.py:292`) | List; create (**single-profile guard: POST 409 if any profile exists**) |
| GET | `/overview` | `StudioOverviewView` (`content_views.py:276`) | Dashboard counts |
| GET | `/analytics` | `AnalyticsOverviewView` | Aggregate analytics |
| GET | `/audit` | `AdminAuditListView` | Audit events |
| GET, POST | `/privacy` | `PrivacyAdminView` | Privacy/retention settings |
| GET, POST | `/identity` | `IdentityAdminList` (`identity_views.py:102`) | Identity sections |
| POST | `/identity/reorder` | `IdentityReorderView` | Reorder |
| GET, PATCH, DELETE | `/identity/<pk>` | `IdentityAdminDetail` (`identity_views.py:133`) | Identity section |
| GET, POST | `/social-links` | `SocialLinkAdminList` (`content_views.py:192`) | Social links |
| PATCH, DELETE | `/social-links/<pk>` | `SocialLinkAdminDetail` (`content_views.py:221`) | Social link |
| GET, POST | `/media` | `MediaListView` (`media_views.py:82`) | Media list; upload |
| PATCH, DELETE | `/media/<pk>` | `MediaDetailView` (`media_views.py:136`) | Edit details (**no visibility change**); delete unreferenced |
| GET | `/contact/messages` | `ContactInboxView` (`contact_views.py:121`) | Inbox |
| PATCH, DELETE | `/contact/messages/<pk>` | `ContactInboxDetailView` (`contact_views.py:129`) | Update/archive |
| POST | `/contact/messages/<pk>/retry` | `ContactRetryView` (`contact_views.py:148`) | Retry delivery |
| GET | `/newsletter/subscribers` | `NewsletterSubscribersView` | List |
| GET | `/newsletter/subscribers/export` | `NewsletterExportView` | CSV export |
| GET, POST, DELETE | `/newsletter/subscribers/<pk>` | `NewsletterSubscriberDetailView` | Detail/actions |
| GET, POST | `/newsletter/campaigns` | `NewsletterCampaignsView` | Campaigns |
| GET, PATCH, DELETE | `/newsletter/campaigns/<pk>` | `NewsletterCampaignDetailView` | Campaign |
| GET, POST | `/newsletter/campaigns/<pk>/action` | `NewsletterCampaignActionView` | Send/test actions |
| GET | `/newsletter/campaigns/<pk>/deliveries` | `NewsletterCampaignDeliveriesView` | Delivery report |
| GET | `/newsletter/outbox` | `NewsletterOutboxView` | Outbox |
| GET | `/newsletter/overview` | `NewsletterOverviewView` | Overview |
| GET, POST | `/newsletter/suppressions` | `NewsletterSuppressionsView` | Suppression list |
| DELETE | `/newsletter/suppressions/<pk>` | `NewsletterSuppressionDetailView` | Remove suppression |
| GET | `/newsletter/config` | `NewsletterConfigView` | Config (read) |
| GET | `/newsletter/deliveries` | `NewsletterDeliveriesView` | Deliveries |
| POST | `/newsletter/deliveries/<pk>/retry` | `NewsletterDeliveryRetryView` | Retry |
| GET, POST | `/gallery/entries` | `GalleryAdminEntries` (`gallery_views.py:179`) | Entries |
| PATCH, DELETE | `/gallery/entries/<pk>` | `GalleryAdminEntry` (`gallery_views.py:192`) | Entry |
| GET, POST | `/gallery/<kind>` | `GalleryAdminTaxonomy` (`gallery_views.py:221`) | Albums/categories/tags |
| PATCH, DELETE | `/gallery/<kind>/<pk>` | `GalleryAdminTaxonomyDetail` (`gallery_views.py:247`) | Taxonomy term |
| POST | `/gallery/batch/<action>` | `GalleryAdminBatch` (`gallery_views.py:295`) | create / reorder / publish (100 max) |
| GET, POST | `/professional/<kind>` | `ProfessionalAdminList` (`professional_views.py:104`) | Professional entries |
| PATCH, DELETE | `/professional/<kind>/<pk>` | `ProfessionalAdminDetail` (`professional_views.py:121`) | Entry |
| GET, POST | `/editorial/<kind>` | `EditorialAdminList` (`influences_views.py:114`) | Influences/services |
| PATCH, DELETE | `/editorial/<kind>/<pk>` | `EditorialAdminDetail` (`influences_views.py:131`) | Entry |
| POST | `/career/credentials/import` | `CareerCredentialImportView` (`career_views.py:453`) | JSON import (dry-run supported) |
| GET, POST | `/career/<resource>` | `CareerAdminList` (`career_views.py:329`) | organizations / education / experiences / skill-groups / skills / credentials |
| GET, PATCH, DELETE | `/career/<resource>/<pk>` | `CareerAdminDetail` (`career_views.py:378`) | Entry |
| GET, POST | `/portfolio/technologies` | `PortfolioAdminTechnologyList` (`portfolio_views.py:103`) | Technologies |
| PATCH, DELETE | `/portfolio/technologies/<pk>` | `PortfolioAdminTechnologyDetail` (`portfolio_views.py:130`) | Technology |
| GET, POST | `/portfolio/projects` | `PortfolioAdminList` (`portfolio_views.py:175`) | Case studies |
| GET, PATCH, DELETE | `/portfolio/projects/<pk>` | `PortfolioAdminDetail` (`portfolio_views.py:201`) | Case study |
| GET | `/portfolio/projects/<pk>/preview` | `PortfolioAdminPreview` (`portfolio_views.py:239`) | Preview |
| GET, POST | `/writing/articles` | `WritingArticleList` (`article_views.py:245`) | Articles |
| GET, PATCH, DELETE | `/writing/articles/<pk>` | `WritingArticleDetail` (`article_views.py:300`) | Article |
| GET, POST | `/writing/articles/<pk>/preview` | `WritingArticlePreview` (`article_views.py:327`) | Preview |
| POST | `/writing/articles/<pk>/draft` | `WritingArticleDraftView` (`article_views.py:341`) | Save draft |
| POST | `/writing/articles/<pk>/publish` | `WritingArticlePublishView` (`article_views.py:353`) | Publish |
| POST | `/writing/articles/<pk>/autosave` | `WritingArticleAutosaveView` (`article_views.py:366`) | Autosave |
| GET | `/writing/articles/<pk>/revisions` | `WritingArticleRevisionListView` (`article_views.py:378`) | Revision list |
| POST | `/writing/articles/<pk>/restore` | `WritingArticleRestoreView` (`article_views.py:385`) | Restore revision |
| GET, POST | `/writing/categories` | `WritingCategoryList` (`article_views.py:415`) | Categories |
| GET, PATCH, DELETE | `/writing/categories/<pk>` | `WritingCategoryDetail` (`article_views.py:430`) | Category |
| GET, POST | `/writing/tags` | `WritingTagList` (`article_views.py:457`) | Tags |
| GET, PATCH, DELETE | `/writing/tags/<pk>` | `WritingTagDetail` (`article_views.py:472`) | Tag |

### 3.6 Auth and security

- **Admin access:** `ProtectedView` = `AdminJWTAuthentication` + `[InternalOnly, IsSuperuser]` (`backend/core/auth_views.py:172-175`). `InternalOnly` requires `X-Internal-Auth` equal to `INTERNAL_AUTH_SECRET` via `hmac.compare_digest` (`backend/core/authentication.py`). `IsSuperuser` (`backend/core/permissions.py`).
- **Tokens:** HS256 JWT (`backend/core/authentication.py:23-38`). Access tokens are capped at the session's `expires_at`. Session validity re-checks `revoked_at`, `expires_at`, `is_active`, `is_superuser` on every request (`active_session()`).
- **Token lifetimes (inconsistent — see §8):** `ADMIN_ACCESS_TOKEN_MINUTES` defaults to **60** in `backend/config/settings.py:259`, but `issue_token` falls back to **15** (`backend/core/authentication.py:27`). The BFF cookie `admin_access` is **15 minutes** (`frontend/app/api/admin/[action]/route.ts`, `accessMaxAge = 60 * 15`). Refresh is 30 days; server session 30 days.
- **2FA:** optional TOTP (`backend/core/totp.py`; secret encrypted with `cryptography`), one-time recovery codes stored hashed (`AdminRecoveryCode`), replay protection via `last_totp_step`. Second-factor attempts are capped by a cache counter per (identity, IP) with `ADMIN_TOTP_ATTEMPT_LIMIT` default 5 (`backend/core/auth_views.py:83-90`). The counter is cache-based ("best-effort process/shared-cache budget").
- **Login throttle:** `LoginThrottle` scope `admin_login`, rate **10/min** (`backend/core/auth_views.py:31-36`).
- **CSRF:** Django `CsrfViewMiddleware` is installed (`settings.py`), but the admin API uses bearer tokens and is not session-based. The Next.js BFF enforces its own double-submit check: `Origin` must equal `NEXT_PUBLIC_SITE_URL` origin and `x-csrf-token` must match the `admin_csrf` cookie (`frontend/lib/admin-auth.ts`, `validMutation`).
- **Cookies:** BFF cookies are `httpOnly`, `secure` in production, `sameSite=lax`, path `/` (`frontend/lib/admin-auth.ts`). Django session/CSRF cookies are `Secure`, `HttpOnly`, `SameSite=Lax` when not `DEBUG` (`backend/config/settings.py:67-72`).
- **Server-to-server secret:** `INTERNAL_AUTH_SECRET` is sent as `X-Internal-Auth` from Next.js to Django (`frontend/lib/admin-auth.ts`, `frontend/lib/studio-proxy.ts`). Public read requests do not send it.
- **Headers (Django):** `SECURE_SSL_REDIRECT`, HSTS (1 year, includeSubDomains, preload off), `X_FRAME_OPTIONS=DENY`, `SECURE_CONTENT_TYPE_NOSNIFF`, `SECURE_REFERRER_POLICY=same-origin` (`backend/config/settings.py:67-88`).
- **Rate limits present:** `LoginThrottle` (10/min), `ContactThrottle` (5/hour per `REMOTE_ADDR`, `contact_views.py:22-28`), DB-backed newsletter buckets (`newsletter_views.py:81`, `NewsletterRateBucket`). **No throttle** on public read endpoints, including `/search`.
- **Middleware (full list, `settings.py:105-116`):** `RequestIDMiddleware` (adds `X-Request-ID`; rewrites bare 400/403/404/405/500 bodies for `/api/v1/`), `SecurityMiddleware`, `WhiteNoiseMiddleware`, `SessionMiddleware`, `CommonMiddleware`, `CsrfViewMiddleware`, `AuthenticationMiddleware`, `MessageMiddleware`, `XFrameOptionsMiddleware`. **None filters by user-agent, geography, cookies or consent.**
- **Crawler impact of middleware and throttles:** none for public GET pages. Only the contact POST and login POST are throttled.
- **Audit:** every non-GET admin call is recorded by `ProtectedView._record_mutation` (`auth_views.py:172-220`) into `AdminAuditEvent`; failures in audit writing are logged, not raised.
- **Permission test:** `backend/tests/test_ci_permissions.py` asserts that every mutation endpoint rejects anonymous and non-superuser callers.
- **Public API response headers:** most public views send `Cache-Control: no-store`; search sends `X-Robots-Tag: noindex, nofollow` (`backend/core/search_views.py:48-85`).
- **Backend root:** `root()` returns plain text with the owner's full name (`backend/core/views.py`). Not a crawl issue, but it is hard-coded personal text in code.

### 3.7 Other features

- **Media / images:** uploads go to Cloudinary. `normalize_image()` opens the file with Pillow, rejects decompression bombs, strips metadata by re-creating the image, and saves as JPEG/PNG/WebP (`backend/core/media_services.py:61-90`). SVG is rejected (`backend/tests/test_media.py:75`). Public URL: `https://res.cloudinary.com/<cloud>/image/upload/<public_id>.<format>` only when `visibility=public`, `upload_status=ready` and the public_id matches `personal-brand/media/<32 hex>` (`media_services.py:51-58`). **Alt text is required**, max 250 characters (`media_views.py:44-52`, `media_services.py:94`). **File names are random hex**, so there is no descriptive filename. AVIF output is not generated by the backend. Focal point (`focal_x`, `focal_y`) is stored. Orphan cleanup and reconciliation exist as management commands (`cleanup_media_orphans`, `reconcile_media`).
- **Newsletter:** 13 models, 21 endpoints, provider = Resend, outbox pattern with attempts and leases, rate buckets, cooldowns, suppression, consent events, retention commands (`apply_newsletter_retention`), campaign processor (`process_newsletter_campaigns`). Feature flags default off: `NEWSLETTER_ENABLED`, `NEWSLETTER_CAMPAIGNS_ENABLED`, `NEWSLETTER_TEST_SEND_ENABLED` (`backend/config/settings.py:188`; `render.yaml`).
- **Contact / inbox:** `ContactMessage` stored first, then `notify()` calls Resend synchronously with a 10 s timeout (`backend/core/contact_views.py:61-96`). The API returns **202 regardless of delivery outcome** (`contact_views.py:99-118`). Failed deliveries are stored as `delivery_state='failed'` and visible in the Studio inbox with a retry action. Honeypot field `website` silently accepts (`:109`). Consent is required by the serializer (`:37-42`).
- **Notifications:** only the contact notification and newsletter confirmation emails. No other email.
- **Analytics & privacy:** `ANALYTICS_ENABLED` defaults **True** in `settings.py:245` and is **False** in `render.yaml`. Paths are allow-listed by regex (`backend/core/analytics.py`, `_ALLOWED_PATHS`); bots are **excluded from counting**, not blocked (`_BOT_PATTERN`). Aggregate only (`AnalyticsDaily`), with retention settings in `PrivacySettings`.
- **Search:** `PublicSearchView` (`backend/core/search_views.py:34`) searches across biography, articles, projects, gallery, credentials and initiatives, using a model-to-section mapping defined in the same file. Search pages are `noindex`.
- **Feeds / sitemaps / llms (frontend, fed by backend `/discovery/<slug>`):** `/sitemap.xml` index, `/sitemaps/{pages,articles,projects,gallery}.xml`, `/feed.xml` (RSS 2.0, 100 items), `/feed.json`, `/llms.txt`, `/llms-full.txt`. All depend on `PUBLIC_SITE_URL` in the backend (`knowledge_views.py`, returns 503 when unset or invalid).
- **Background jobs / cron:** none scheduled in repo (no `cron`, `Procfile`, `render` cron). Management commands must be run manually or by an external scheduler not defined here: `apply_analytics_retention`, `apply_newsletter_retention`, `process_newsletter_outbox`, `process_newsletter_campaigns`, `cleanup_media_orphans`, `reconcile_media`, `publication_event_status`, `check_newsletter_config`, `import_credentials`, `import_biography_review`, `review_import_manifest`.

### 3.8 Totals (backend)

- Apps: 1 custom (`core`) + project `config`.
- Concrete models: 57. Abstract bases: 7. Manager/queryset classes: 13.
- URL patterns: 35 public + 74 admin + 3 health/schema = 112 (plus admin site when `DEBUG`).
- View classes with HTTP methods: over 100 (AST pass; the endpoint tables in §3.5 list the URL patterns).
- Migrations: 27.
- Backend test modules: 39 `test_*.py` + 3 scripts (`integration_auth.py`, `integration_bff.py`, `restore_drill.py`).
- Management commands: 11.

---

## 4. Frontend (Next.js)

### 4.1 Router, rendering and data access

- **Router:** App Router (`frontend/app/`). Pages-router not used.
- **Rendering:** every public data fetch calls `connection()` and uses `cache: "no-store"`, `redirect: "error"` and a `publicAbortSignal()` (`frontend/lib/upstream-timeout.ts`). Public pages are therefore **dynamic (SSR on every request)**; no ISR or static generation is in use. `cacheComponents: true` is set in `next.config.ts`.
- **Data pattern:** server components call `frontend/lib/public-*.ts` helpers. The helpers call Django directly at `PUBLIC_BACKEND_URL` or `BACKEND_URL` (default `http://localhost:8001`). There is no BFF hop for public reads.
- **Client components** exist only for interactivity. The public list is in §4.2, column "client".
- **Timeout:** `PUBLIC_UPSTREAM_TIMEOUT_MS` default **3000** ms, minimum 1000 (`frontend/lib/upstream-timeout.ts`). Auth timeout 15 s, read 8 s (`frontend/lib/admin-auth.ts`). Studio proxy 30 s default (`frontend/lib/studio-proxy.ts`).
- **BFF for Studio:** `app/api/studio/[resource]/route.ts` and `[resource]/[id]/route.ts` proxy requests. The allowed targets are a fixed map in `frontend/lib/studio-allowlist.ts` (`COLLECTIONS`, e.g. `"career-organizations": "career/organizations"`), so no client-supplied path reaches `new URL`. Writes trigger `revalidatePublicAfterWrite()` (`frontend/lib/studio-proxy.ts:22`, `frontend/lib/public-revalidation.ts`), which calls `revalidatePath` for a fixed list.
- **Auth BFF:** `app/api/admin/[action]/route.ts` handles `csrf`, `me`, `login`, `refresh`, `logout`, `revoke-all`. Tokens are stored in httpOnly cookies `admin_access` and `admin_refresh`. `app/api/admin/security/route.ts` handles security/2FA.
- **Contact and newsletter:** `app/api/contact/route.ts` checks `Origin`, requires JSON, limits body to 8 KB, forwards to Django with 15 s timeout, maps 202/400/429/503 (`frontend/app/api/contact/route.ts`).
- **Search:** client dialog calls `/api/search?q=` (`frontend/components/public/search-dialog.tsx:23`); `/search` page is the server-rendered noindex results page.
- **Type safety:** `lib/schema.generated.ts` from `openapi-typescript`; public types derive from it (`frontend/lib/public-articles.ts`).

### 4.2 Public routes

Columns: "Server HTML" = main content present in the initial server response (based on server-component structure; not verified by running). "Metadata" = `generateMetadata` or `metadata` export.

| URL | Page file | Shows | Django API(s) | Rendering | Server HTML | Metadata | Client parts |
|---|---|---|---|---|---|---|---|
| `/` | `app/(public)/page.tsx` | Name, headline, projects, articles, photos, initiatives, programmes, milestones, philosophy, enquiry link | `/public/homepage`, `/public/structured-identity/<slug>` | SSR (dynamic) | Yes | Yes (`pageMetadata("Home","/")`) | none |
| `/about` | `app/(public)/about/page.tsx` | Biography (identity page, mode `about`) | `/public/identity/<slug>` | SSR | Yes | Yes | none |
| `/my-story` | `app/(public)/my-story/page.tsx` | Identity page, mode `my-story` | `/public/identity/<slug>` | SSR | Yes | Yes | none |
| `/journey` | `app/(public)/journey/page.tsx` | Identity page, mode `journey` | `/public/identity/<slug>` | SSR | Yes | Yes | none |
| `/philosophy` | `app/(public)/philosophy/page.tsx` | Identity page, mode `philosophy` | `/public/identity/<slug>` | SSR | Yes | Yes | none |
| `/vision` | `app/(public)/vision/page.tsx` | Identity page, mode `vision` | `/public/identity/<slug>` | SSR | Yes | Yes | none |
| `/profile` | `app/(public)/profile/page.tsx` | Full identity page + JSON-LD `ProfilePage`/`Person` | `/public/identity/<slug>`, `/public/structured-identity/<slug>` | SSR | Yes | Yes (dynamic title from identity name) | none |
| `/experience` | `app/(public)/experience/page.tsx` | Career (experience) | `/public/career/<slug>` | SSR | Yes | Yes | none |
| `/education` | `app/(public)/education/page.tsx` | Career (education) | `/public/career/<slug>` | SSR | Yes | Yes | none |
| `/skills` | `app/(public)/skills/page.tsx` | Career (skills) | `/public/career/<slug>` | SSR | Yes | Yes | none |
| `/certifications` | `app/(public)/certifications/page.tsx` | Credentials | `/public/career/<slug>` | SSR | Partial (filters) | Yes | `certificate-gallery.tsx` (search/filter state) |
| `/resume` | `app/(public)/resume/page.tsx` | Résumé view + "Download approved PDF" | `/public/resume/<slug>` | SSR | Yes | Yes | PrintButton |
| `/portfolio` | `app/(public)/portfolio/page.tsx` | Case-study grid, fallback text if API fails | `/public/portfolio` | SSR | Partial (filters) | Yes | `portfolio-grid.tsx` (category/technology filter state) |
| `/portfolio/[slug]` | `app/(public)/portfolio/[slug]/page.tsx` | Case study + JSON-LD (SoftwareApplication / WebSite / CreativeWork) | `/public/portfolio/<slug>` | SSR; `notFound()` on missing | Yes | Yes (dynamic; `noindex` if not found) | none |
| `/writing` | `app/(public)/writing/page.tsx` | Essays list (writing API) | `/public/writing`, `/public/writing/taxonomy` | SSR | Yes | Yes | none |
| `/articles` | `app/(public)/articles/page.tsx` | Article list (reading API) — duplicate of `/writing` | `/public/articles` | SSR; `notFound()` if `?page` used on this branch (`article-pages.tsx:34`) | Yes | Yes | none |
| `/articles/category/[slug]` | `app/(public)/articles/category/[slug]/page.tsx` | Articles by category | `/public/articles/category/<slug>` | SSR | Yes | Yes (dynamic) | none |
| `/articles/tag/[slug]` | `app/(public)/articles/tag/[slug]/page.tsx` | Articles by tag | `/public/articles/tag/<slug>` | SSR | Yes | Yes (dynamic) | none |
| `/articles/[slug]` | `app/(public)/articles/[slug]/page.tsx` | Article body (sanitised HTML), cover, references, related; JSON-LD Article + BreadcrumbList | `/public/articles/<slug>`, `/public/structured-identity/<slug>` | SSR; `notFound()` on missing | Yes | Yes (dynamic; `noindex` if not found or `seo.noindex`) | `ArticleInteractions` (progress), `CopyLink` |
| `/gallery` | `app/(public)/gallery/page.tsx` | Photo grid | `/public/gallery` | SSR | Partial (lightbox state) | Yes | `gallery-grid.tsx` (selected index) |
| `/gallery/[slug]` | `app/(public)/gallery/[slug]/page.tsx` | Photo + ImageObject and BreadcrumbList JSON-LD | `/public/gallery/<slug>` | SSR; `notFound()` on missing | Yes | Yes (dynamic; `noindex` if not found) | CopyLink |
| `/initiatives` | `app/(public)/initiatives/page.tsx` | Initiatives (professional kind) | `/public/professional/initiatives` | SSR | Yes | Yes | none |
| `/teaching` | `app/(public)/teaching/page.tsx` | Teaching resources / programmes | `/public/professional/teaching` | SSR | Yes | Yes | none |
| `/speaking` | `app/(public)/speaking/page.tsx` | Speaking events | `/public/professional/speaking` | SSR | Yes | Yes | none |
| `/media` | `app/(public)/media/page.tsx` | Media appearances | `/public/professional/media` | SSR | Yes | Yes | none in page file (`professional-pages.tsx` not opened for embeds) |
| `/influences` | `app/(public)/influences/page.tsx` | Influences | `/public/influences` | SSR | Yes | Yes | none |
| `/services` | `app/(public)/services/page.tsx` | Services | `/public/services` | SSR | Yes | Yes | none |
| `/knowledge` | `app/(public)/knowledge/page.tsx` | Link list of articles/projects/gallery + bio | `/public/discovery/<slug>` | SSR; fallback text if unavailable | Yes | Yes | none |
| `/contact` | `app/(public)/contact/page.tsx` | Contact form | `/api/contact` (BFF) → `/public/contact` | SSR shell | Yes (form markup) | Yes | `contact-form.tsx` (client) |
| `/privacy` | `app/(public)/privacy/page.tsx` | Privacy text | `/public/privacy` | SSR | Yes | Yes (`index: true`) | none |
| `/search` | `app/(public)/search/page.tsx` | Search results for `?q=` | `/public/search?q=` | SSR (only with `q`) | Yes (with `q`) | Yes (`noindex, nofollow`) | search-dialog (client) |
| `/newsletter` | `app/(public)/newsletter/page.tsx` | Subscribe page | `/public/newsletter/status` | SSR | Yes | Yes (`noindex`) | `newsletter.tsx` (client) |
| `/newsletter/confirm` | `app/(public)/newsletter/confirm/page.tsx` | Confirm subscription | `/public/newsletter/confirm` (POST) | SSR shell | Yes | Yes (`noindex`) | client |
| `/newsletter/unsubscribe` | `app/(public)/newsletter/unsubscribe/page.tsx` | Unsubscribe | `/public/newsletter/unsubscribe` (POST) | SSR shell | Yes | Yes (`noindex`) | client |

Additional public-tree files: `app/(public)/layout.tsx` (shell for all public pages), `app/(public)/error.tsx` ("This page is unavailable."), `app/not-found.tsx` (404 page, `Page not found.`), `app/robots.ts`, `app/sitemap.xml/route.ts`, `app/sitemaps/[name]/route.ts`, `app/feed.xml/route.ts`, `app/feed.json/route.ts` (not opened), `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts`.

Dynamic route segments: 5 (`articles/[slug]`, `articles/category/[slug]`, `articles/tag/[slug]`, `gallery/[slug]`, `portfolio/[slug]`).

### 4.3 Studio (admin) routes

Layouts: `app/(admin)/layout.tsx` and `app/(admin)/admin/layout.tsx` set `robots: noindex, nofollow` (and `nocache`). `app/(admin)/admin/(studio)/layout.tsx` wraps pages in `StudioShell`. Counts are **static** `<input | <select | <textarea | <Field | <MediaLibrary | checkbox` occurrences in the page or the component it renders (not rendered fields; conditional fields are counted once).

| URL | Page file (component) | Manages | Form fields (static) | API(s) (via `/api/studio/...` BFF unless noted) |
|---|---|---|---|---|
| `/admin` | `app/(admin)/admin/page.tsx` | Sign-in | 3 | `/api/admin/csrf`, `/api/admin/login`, `/api/admin/me` |
| `/admin/dashboard` | `(studio)/dashboard/page.tsx` | Overview counts, activity | 0 | `overview` |
| `/admin/profiles` | `(studio)/profiles/page.tsx` | Profile list, search, status filter, create dialog | 4 | `profiles` (GET, POST) |
| `/admin/profiles/[id]` | `(studio)/profiles/[id]/page.tsx` | Profile edit, readiness, publish-together, preview link | 10 | `profiles/<id>`, `?view=readiness`, `publish-together`, `settings` |
| `/admin/profiles/[id]/identity` | `.../identity/page.tsx` | Biography sections, reorder, portrait, delete | 15 | `identity`, `identity/reorder`, `profiles/<id>/portrait` |
| `/admin/profiles/[id]/career` | `.../career/page.tsx` → `components/admin/career-editor.tsx` | Six resource tabs (`?tab=`) + Import tab | 12 | `career-<resource>`, `career/credentials/import` |
| `/admin/profiles/[id]/portfolio` | `.../portfolio/page.tsx` → `portfolio-editor.tsx` | Case studies and technologies tabs (`?tab=`), preview | 59 | `portfolio-projects`, `portfolio-technologies`, `portfolio/projects/<id>/preview` |
| `/admin/profiles/[id]/social-links` | `.../social-links/page.tsx` | Social links | 8 | `social-links` |
| `/admin/preview/[id]` | `app/(admin)/admin/preview/[id]/page.tsx` | Preview of public profile (noindex) | 0 | `profiles/<id>?view=preview` |
| `/admin/writing` | `(studio)/writing/page.tsx` → `writing-list.tsx` | Article list, archive/delete | 5 | `writing-articles` |
| `/admin/writing/new` | `(studio)/writing/new/page.tsx` → `writing-editor.tsx` | New article (rich text, cover, taxonomy, references, publish) | 32 | `writing-articles`, `writing-categories`, `writing-tags`, `profiles` |
| `/admin/writing/[id]` | `(studio)/writing/[id]/page.tsx` → `writing-editor.tsx` | Edit article, revisions, restore, autosave, publish | 32 | `writing-articles/<id>`, `.../draft`, `.../publish`, `.../autosave`, `.../revisions`, `.../restore`, `.../preview` |
| `/admin/gallery` | `(studio)/gallery/page.tsx` → `gallery-editor.tsx` | Entries, batch publish/reorder, albums/categories/tags tabs (`?tab=`) | 16 | `gallery-entries`, `gallery-albums/categories/tags`, `gallery-publish`, `gallery-reorder`, `gallery-create` |
| `/admin/professional` | `(studio)/professional/page.tsx` → `professional-editor.tsx` | Initiatives/programmes/teaching/speaking/media (`?tab=`) | 23 | `professional-<kind>` |
| `/admin/editorial` | `(studio)/editorial/page.tsx` → `editorial-editor.tsx` | Influences/services (`?tab=`) | 15 | `editorial-<kind>` |
| `/admin/inbox` | `(studio)/inbox/page.tsx` → `contact-inbox.tsx` | Contact messages, retry, archive | 0 (buttons only) | `contact-messages` |
| `/admin/newsletter` | `(studio)/newsletter/page.tsx` + `layout.tsx` → `newsletter-overview.tsx` | Overview | 0 | `newsletter-overview` |
| `/admin/newsletter/subscribers` | `.../subscribers/page.tsx` → `newsletter-subscribers.tsx` | Subscribers, export | 5 | `newsletter-subscribers` |
| `/admin/newsletter/campaigns` | `.../campaigns/page.tsx` → `newsletter-campaigns.tsx` | Campaign list | 0 | `newsletter-campaigns` |
| `/admin/newsletter/campaigns/new` | `.../campaigns/new/page.tsx` → `newsletter-campaign-editor.tsx` | Campaign editor | 6 | `newsletter-campaigns` |
| `/admin/newsletter/campaigns/[id]` | `.../campaigns/[id]/page.tsx` → `newsletter-campaign-editor.tsx` | Campaign editor (edit, actions) | 6 | `newsletter-campaigns/<id>`, `/action`, `/deliveries` |
| `/admin/newsletter/delivery-reports` | `.../delivery-reports/page.tsx` → `newsletter-deliveries.tsx` | Delivery reports, retry | 3 | `newsletter-deliveries` |
| `/admin/newsletter/suppression` | `.../suppression/page.tsx` → `newsletter-suppression.tsx` | Suppression list | 3 | `newsletter-suppressions` |
| `/admin/newsletter/settings` | `.../settings/page.tsx` → `newsletter-settings.tsx` | Newsletter config (read) | 0 (may use other markup) | `newsletter-config` |
| `/admin/analytics` | `(studio)/analytics/page.tsx` | Aggregate analytics, audit log | 0 | `analytics`, `audit` |
| `/admin/privacy` | `(studio)/privacy/page.tsx` | Analytics and retention settings | 4 | `privacy` |
| `/admin/security` | `(studio)/security/page.tsx` → `security-panel.tsx` | Sessions, 2FA setup/disable, recovery codes | 7 | `/api/admin/security`, `two-factor-*`, `session-revoke` |
| `/admin/design-system` | `app/(admin)/admin/design-system/page.tsx` | Internal design-system showcase (listed in Studio nav) | 1 | none |

Studio shell (`frontend/components/admin/studio-shell.tsx`): sidebar with a search box and a `MediaLibrary` in the sidebar on every Studio page; toasts via a context; sign-out and sign-out-all; mobile `<details>` menu. Newsletter has its own 7-item sub-navigation (`frontend/components/admin/newsletter-nav.tsx`).

### 4.4 Navigation (as in code)

**Public header** (`frontend/components/public/shell.tsx`, `frontend/components/public/navigation.tsx`): wordmark (`site.display_name`, else "Home") → main nav → search dialog → theme toggle. Main nav = `NAVIGATION` (`frontend/lib/public-site.ts`) **filtered by the backend's `site.navigation` list**. Full `NAVIGATION` order: About `/about`, Experience `/experience`, Education `/education`, Skills `/skills`, Certifications `/certifications`, Résumé `/resume`, Portfolio `/portfolio`, **Work `/work` (no route)**, Writing `/writing`, Gallery `/gallery`, Initiatives `/initiatives`, Teaching `/teaching`, Speaking `/speaking`, Media `/media`, Influences `/influences`, Services `/services`, Contact `/contact`.

**Public footer** (`shell.tsx`): newsletter panel, display name, "A personal website." text, footer nav = Home, the same filtered items, Privacy `/privacy`, Sitemap `/sitemap.xml`, and social links from the backend.

**Backend navigation derivation** (`backend/core/content_views.py:74-100`, `site_navigation()`): items appear only if content exists (e.g. `experience` if a public Experience row exists; `writing` if a public article exists; `gallery` if a public gallery entry exists). `work` is never added by this function.

**Studio sidebar** (`frontend/components/admin/studio-shell.tsx:12-23`): Overview `/admin/dashboard`, Profiles `/admin/profiles`, Writing `/admin/writing`, Gallery `/admin/gallery`, Initiatives `/admin/professional`, Influences and services `/admin/editorial`, Inbox `/admin/inbox`, Newsletter `/admin/newsletter`, Analytics and audit `/admin/analytics`, Privacy `/admin/privacy`, Security and recovery `/admin/security`, Design system `/admin/design-system`. Profile sub-pages (identity, career, portfolio, social links) are reached from `/admin/profiles/[id]`, not from the sidebar.

### 4.5 Component inventory

- `components/public` (22 files): `shell`, `navigation` (client), `homepage`, `identity-page`, `career-pages`, `portfolio-pages`, `portfolio-grid` (client), `writing-pages`, `article-pages`, `article-interactions` (client), `gallery-grid` (client), `certificate-gallery` (client), `professional-pages`, `editorial-pages`, `contact-form` (client), `newsletter` / `newsletter-panel` (client), `search-dialog` (client), `analytics-beacon` (client), `json-ld`, `print-button` (client), `consent-video` (client).
- `components/admin` (27 files): `studio-shell`, `crud` (`CrudList`), `confirmation-dialog`, `permanent-delete`, `media-library` (client, dialog via `createPortal`), `writing-editor`, `writing-list`, `rich-text-editor` (Tiptap), `career-editor`, `portfolio-editor`, `gallery-editor`, `professional-editor`, `editorial-editor`, `contact-inbox`, `publishing-readiness-panel`, `site-settings-panel`, `security-panel`, `status-chip`, `validation-message`, newsletter family (`newsletter-*` 9 files).
- `components/design-system`: `primitives.tsx` (Breadcrumbs, Card, Field, Tabs-like wrappers), `interactive.tsx`.
- `components/shared/use-document-title.ts`.
- **Forms:** native controlled inputs with `useState`; no form library. **State:** local component state only; no global store. **Toasts:** a custom React context in `studio-shell.tsx`. **Modals:** native `<dialog>` (`profiles/page.tsx`) and `createPortal` (`media-library.tsx`). **Confirmations:** mostly `window.confirm()`, plus `confirmation-dialog.tsx` and `permanent-delete.tsx` (typed confirmation). **Tables:** `CrudList` (`components/admin/crud.tsx`) and plain `<ul>` lists.

### 4.6 Styling and design

- Tokens: `frontend/app/globals.css` declares `@import "tailwindcss"` (line 1), `@theme inline` (line 28) with `--color-background`, `--color-foreground`, `--font-sans`, `--font-mono`; dark mode through `@media (prefers-color-scheme: dark)` (line 35) and a manual `data-theme` toggle (`navigation.tsx` `ThemeToggle`).
- Fonts: body Inter Variable, headings Montserrat Variable (`globals.css:180`), article/editorial headings Playfair Display Variable (`:137`, `:150`, `:182`), mono Geist Mono. Inter, Montserrat and Playfair are loaded via `@fontsource-variable` imports; Geist via `next/font/google` (`frontend/app/layout.tsx`).
- Spacing and layout: `ds-container`, `py-16`/`py-20` utilities; `studio-*` and `public-*` class families.
- **Inconsistencies:** two input styles (`ds-input` vs raw Tailwind `rounded border p-2` in `components/admin/media-library.tsx:182`); two button families (`ds-button` and `ds-link` vs ad-hoc `rounded border` buttons); mixed semantic CSS and utility classes in the same component; three ways to show status (`StatusChip`, plain text, and `· status` suffix); font loading duplicated (`next/font` Geist and `@fontsource` for other faces).
- Responsive: mobile menus via `<details>` in both public nav and Studio; breakpoints via Tailwind `sm:`/`lg:` and custom CSS. No visual check was run.

---

## 5. How data flows end to end

**(a) Visitor loads the homepage.** Browser requests `/` → Next.js (Vercel) renders `app/(public)/page.tsx` on the server. `getHomepage()` (`frontend/lib/public-home.ts`) calls `GET {PUBLIC_BACKEND_URL}/api/v1/public/homepage` with `cache: no-store` and a 3 s abort. `getStructuredIdentity()` (`frontend/lib/seo.ts`) calls `/api/v1/public/structured-identity/{SITE_PROFILE_SLUG}`. The layout (`app/(public)/layout.tsx`) calls `getPublicSite()` (`frontend/lib/public-site.ts`) → `/api/v1/public/site-settings/{slug}`. Django's `PublicHomepageView` (`backend/core/home_views.py:60`) returns the aggregate, filtered by the publication managers. Next renders `HomepageContent` (`components/public/homepage.tsx`) with a JSON-LD `WebSite` block (`components/public/json-ld.tsx`), and the HTML is returned. Client JavaScript then hydrates the header navigation, search dialog, theme toggle, and the analytics beacon, which POSTs `/api/analytics` (`components/public/analytics-beacon.tsx:10`) → `/api/v1/public/analytics/event`.

**(b) Owner logs in (with 2FA).** `/admin` (`app/(admin)/admin/page.tsx`) → the client fetches `GET /api/admin/csrf` (BFF sets `admin_csrf` cookie and returns the token) → `POST /api/admin/login` with `x-csrf-token`, `Origin` check (`frontend/lib/admin-auth.ts` `validMutation`) → BFF calls `POST {BACKEND_URL}/api/v1/admin/auth/login` with `X-Internal-Auth` (`authRequest`). Django `LoginView` (`backend/core/auth_views.py:121`) checks username/password, then if TOTP is enabled returns `{two_factor_required: true}` → client re-submits with `code` → `_verify_second_factor()` (TOTP or recovery code) with a per-IP attempt budget → Django creates `AdminSession` and returns access + refresh tokens → BFF sets httpOnly cookies `admin_access` (15 min) and `admin_refresh` (30 days). The Studio shell then calls `/api/admin/me` (`StudioShell` `verify()`), refreshing on 401 via `/api/admin/refresh`.

**(c) Owner creates an article and it becomes visible.** `/admin/writing/new` (`components/admin/writing-editor.tsx`) loads profiles (`/api/studio/profiles?page=1&status=published`), categories and tags. Saving calls `POST /api/studio/writing-articles` (BFF → `studioProxy` → `POST /api/v1/admin/writing/articles`). `WritingArticleList.post` (`backend/core/article_views.py:245`) validates and saves; `Article.clean()` renders `body` through `render_tiptap` (`backend/core/models.py:901`, `backend/core/rich_text.py`); an `ArticleRevision` row is recorded for the change. Publish: `POST /api/studio/writing/articles/<id>/publish` → `WritingArticlePublishView`. `Publication.save()` writes a `PublicationInvalidationEvent` (`backend/core/models.py:200-232`). The BFF calls `revalidatePublicAfterWrite()` for fixed paths (`frontend/lib/public-revalidation.ts`). On the public side, `/articles/<slug>` calls `/api/v1/public/articles/<slug>` with `cache: no-store`, so the new article is served on the next request. Visibility requires status published, approved, `publish_at <= now`, and the parent profile and site settings to be public. **Article.clean() does not require `publish_at` (`models.py:895-909`), so omitting it hides the article silently.**

**(d) Owner uploads a gallery photo and it becomes visible.** Upload: the sidebar `MediaLibrary` (`components/admin/studio-shell.tsx`, `components/admin/media-library.tsx`) posts multipart to `/api/media` (BFF) → `POST /api/v1/admin/media` → `upload_media()` (`backend/core/media_services.py:92-120`): Pillow normalisation, Cloudinary upload with `type='authenticated'` when private and `'upload'` when public. **Visibility defaults to Private and cannot be changed afterwards** (`media_views.py:44-52`, `:63-65`). Entry: `/admin/gallery` (`components/admin/gallery-editor.tsx`) → select the asset (`MediaLibrary onSelect`) → fill title, slug, alt, consent, publish_at → `POST /api/studio/gallery-entries` → `GalleryAdminEntries.post` (`backend/core/gallery_views.py:179`); model-level rules such as `GalleryEntry.clean()` (`models.py:1030-1041`) apply on save. Publish: tick the checkbox → "Publish selected" → confirm dialog → `POST /api/studio/gallery-publish` → `GalleryAdminBatch` sets `status='published'`, `approved=True`, `publish_at=now` (`backend/core/gallery_views.py:318-335`). Public: `/gallery` and `/gallery/<slug>` use `GalleryPublicManager`, which requires consent, a public ready image asset, and a due parent profile (`models.py:998-1001`). **If the asset is private, the photo never appears.** `gallery_views.py:162` also contains a check that rejects a published+approved entry whose asset is not public; the exact response was not opened.

**(e) Visitor sends a contact message.** `/contact` (`components/public/contact-form.tsx`) → `POST /api/contact` (BFF). The BFF checks `Origin` against `NEXT_PUBLIC_SITE_URL`, requires JSON, limits the body to 8 KB, and forwards to `POST {BACKEND_URL}/api/v1/public/contact` (`frontend/app/api/contact/route.ts`). Django `ContactSubmitView` (`backend/core/contact_views.py:99-118`) enforces the 5/hour per-IP throttle, returns 202 silently when the honeypot `website` is filled, validates consent, creates `ContactMessage`, then calls `notify()` synchronously. `notify()` posts to `https://api.resend.com/emails` with a 10 s timeout (`contact_views.py:61-96`). The response is **202 whether or not delivery succeeded**. The message appears in `/admin/inbox` with `delivery_state` and a retry action.

**(f) A search engine or AI crawler requests an article page.**
- **Request:** `GET /articles/<slug>` → Next renders dynamically (no cache). The page calls `getReadingArticle()` → `GET /api/v1/public/articles/<slug>` with a 3 s timeout (`frontend/lib/public-articles.ts`). `generateMetadata` calls the same function again. `getStructuredIdentity()` is also called.
- **HTML without JavaScript:** full article body as sanitised HTML (`safe_html`), `<h1>` title, kicker, byline, `<time datetime>`, cover `<Image>` with alt text. `<title>` = `meta_title` or title; `<meta name="description">` = `meta_description` or excerpt; `<link rel="canonical">` = `canonical_url` override or `/articles/<slug>`; OpenGraph (`type=article`, `publishedTime`, image if cover); Twitter card (`summary_large_image` if cover). JSON-LD `Article` (author = `Person` `@id` if the name matches the owner, else name) and `BreadcrumbList`. `<html lang="en">`. Robots: none unless `seo.noindex` is true, in which case `index:false, follow:true`.
- **Backend slow or down (3 s timeout exceeded or non-2xx):** `getReadingArticle()` returns `null` → `ArticleDetail` calls `notFound()` (`frontend/components/public/article-pages.tsx:72`) → **HTTP 404** and `generateMetadata` returns `robots: {index:false}` with title "Article not found". A crawler that hits this during an outage can drop the URL.
- **Backend returns 5xx:** treated the same as down (`response.ok` false → `null`).
- **Sitemap or feed during outage:** `/sitemaps/*.xml` and `/feed.xml` return **503** ("Discovery unavailable") (`frontend/lib/discovery.ts`, `headers` with `no-store`).

---

## 6. Friction and complexity measurements

### 6.1 Flow (c): article from zero to publicly visible

Counts are estimates from the form code (`frontend/components/admin/writing-editor.tsx`, 32 static fields) and the server rules above.

- **Screens:** sign-in (1) → `/admin/writing` list (2) → `/admin/writing/new` editor (3). Optional: media library dialog if a cover is needed.
- **Setup done once (not per article):** profile published/approved/due, site settings published/approved/due, social/identity optional.
- **Required to be public:** `title`, `slug`, `profile`, `body` (checked in `clean()`), `status=published`, `approved=true`, `publish_at` (not enforced by server, see §5c).
- **Field actions, minimum:** title, slug, body, status, approved, publish date ("Set publish time to now" button) = 6 field actions + 1 save/publish click + sign-in 2 fields + 1 submit.
- **Fields available in the editor:** profile, title, subtitle, excerpt, slug, category, tags, author, cover (upload = 6 more fields: file, alt, caption, credit, visibility, focal x/y), body, meta title, meta description, canonical URL, noindex, featured, featured order, private note, references (repeatable: label, URL, kind, note, public flag), status, approved, publish time.
- **Estimated clicks/actions:** about 10–12 from sign-in to visible, plus the one-time setup.
- **Silent failure:** omitted `publish_at` hides the article with no error.

### 6.2 Flow (d): gallery photo from zero to publicly visible

- **Screens:** sign-in (1) → upload via sidebar media library (in-page) → `/admin/gallery` (2) with the media dialog.
- **Upload fields:** file, alt (required, ≤250), caption, credit, visibility (default **Private**), focal x, focal y = 7 inputs.
- **Entry fields:** profile, asset (via dialog), title, slug, alt, caption, location, credit, story, consent checkbox, publish time (+ "Set now") = 11 inputs. Then "Create draft".
- **Publish:** tick the row checkbox → "Publish selected" → confirm → (batch sets status, approved, publish_at).
- **Estimated clicks/actions:** about 14–18, plus a second round trip if the photo must be made public (not possible; see below).
- **Blocking fact:** a photo uploaded as Private stays private. No endpoint changes visibility (`backend/core/urls.py` has only `media` list/create and `media/<pk>` patch-details/delete). The owner must delete (only if unreferenced, `media_views.py:156`, UI `media-library.tsx:127`) and re-upload as Public.
- **Silent failure:** the entry saves and "Publish selected" succeeds, but the photo never shows.

### 6.3 Flow (e): contact message

- Visitor: 1 page; fields name, email, subject, message, consent (5 fields), 1 submit.
- Server: always 202 after storing. If Resend fails, the message is stored with `delivery_state='failed'`; the visitor is not told. The owner sees it only by opening the Inbox.

### 6.4 Studio sections rated (single-owner personal brand)

| Section | Rating | One-line reason |
|---|---|---|
| Overview (`/admin/dashboard`) | Nice-to-have | Counts only; useful but not needed to publish |
| Profiles (`/admin/profiles`, `/admin/profiles/[id]`) | Essential | Owner identity and publish-together gate |
| Identity (`.../identity`) | Essential (merge candidate) | Biography sections; overlaps with profile bio and About/Journey pages |
| Career (`.../career`, six tabs + import) | Essential but heavy | Six resource types each with precision dates; organizations are a separate concept |
| Portfolio (`.../portfolio`, 2 tabs) | Essential | Case studies are the core proof of work |
| Social links (`.../social-links`) | Essential (small) | Few rows; needed for `sameAs` |
| Writing (`/admin/writing`) | Essential | The main content type |
| Gallery (`/admin/gallery`, 4 tabs) | Essential (entries); probably unnecessary (albums/categories/tags) | Taxonomy is rarely needed for a one-person gallery |
| Initiatives (`/admin/professional`, 5 kinds) | Nice-to-have, overlapping | Five kinds with near-identical forms; some duplicate Projects |
| Influences and services (`/admin/editorial`) | Nice-to-have | Two small kinds with private notes |
| Inbox (`/admin/inbox`) | Essential | Contact messages must be seen |
| Newsletter (7 sub-screens) | Probably unnecessary now | Feature flags default off; 13 tables, 21 endpoints |
| Analytics and audit (`/admin/analytics`) | Nice-to-have (audit is useful) | Aggregate counts; audit log helps security review |
| Privacy (`/admin/privacy`) | Nice-to-have | Retention knobs; a single owner rarely changes them |
| Security and recovery (`/admin/security`) | Essential | Sessions, 2FA, recovery codes |
| Design system (`/admin/design-system`) | Probably unnecessary | Developer showcase in the owner's nav |
| Preview (`/admin/preview/[id]`) | Nice-to-have | Useful for checking the public profile |

### 6.5 Public pages rated (with SEO value)

| Page | Rating | SEO value | Note |
|---|---|---|---|
| `/` | Essential | High | Homepage with WebSite JSON-LD |
| `/about` | Essential | High | Biography; overlaps `/profile` |
| `/profile` | Essential | High | ProfilePage + Person JSON-LD (strongest entity page) |
| `/my-story`, `/journey`, `/philosophy`, `/vision` | Probably unnecessary (duplicate) | Low–Medium | Same component, same API, no nav link; thin/duplicate content risk |
| `/experience` | Essential | High | Career facts |
| `/education` | Essential | Medium | Overlaps `/experience` and `/certifications` |
| `/skills` | Essential | Medium | Skill names; no proficiency |
| `/certifications` | Essential | Medium | Verified credentials |
| `/resume` | Nice-to-have | Low | PDF link is blocked and noindexed (see §7.1) |
| `/portfolio` | Essential | High | Case-study grid |
| `/portfolio/[slug]` | Essential | High | Case-study detail (CreativeWork/SoftwareApplication) |
| `/writing` | Essential | High | Essay list |
| `/articles` (+ category, tag) | Probably unnecessary (duplicate of `/writing`) | High content, duplicated | Same `Article` data through a second API |
| `/articles/[slug]` | Essential | High | Article detail: Article + Breadcrumb JSON-LD |
| `/gallery` | Nice-to-have | Medium | Image grid, client lightbox |
| `/gallery/[slug]` | Nice-to-have | Medium | ImageObject JSON-LD; many thin pages if few captions |
| `/initiatives`, `/teaching`, `/speaking`, `/media` | Nice-to-have (overlapping) | Medium–Low | Four pages from one component; can be thin |
| `/influences`, `/services` | Nice-to-have | Low–Medium | Services relevant to enquiries |
| `/knowledge` | Probably unnecessary | Low | Link list duplicating sitemap/llms/feeds |
| `/contact` | Essential | Medium | Conversion page |
| `/privacy` | Essential (legal) | Low | Indexable by design |
| `/search` | Nice-to-have | none (noindex) | Results page |
| `/newsletter*` | Probably unnecessary now | none (noindex) | Feature flag off by default |

### 6.6 Over-engineering candidates (one-person site)

- **Publication quintet on every row:** `status`, `approved`, `publish_at`, `revision`, `owner` (`backend/core/models.py:183-192`). Both `status` and `approved` are required for visibility.
- **Consent flags:** `GalleryEntry.consent` (`models.py:1004+`, checked at `1039-1040`), `ContactMessage.consent` (`:1181`), `NewsletterSubscriber.consent_requested_at` + `NewsletterConsentEvent` (`:1197`, `:1309`).
- **Rights and claim flags:** `ProfessionalContent.video_rights_approved`, `attachment_rights_approved` (`:1053-1055`); `ProjectMetric.claim_approved` (`:734`, evidence check `:742-747`); `is_confidential` on Project, Experience, ProjectMedia; `private_note` on Article and Influence.
- **Revision machinery:** `revision` on Publication and MediaAsset; `ArticleRevision` table (`:910`); `ContentAudit` (`:299`); `PublicationInvalidationEvent` (`:234`) with no consumer.
- **Newsletter stack:** 13 tables including `NewsletterRateBucket` (`:1294`), `NewsletterCooldown` (`:1300`), `NewsletterDeliveryAttempt` (`:1273`), `NewsletterOutboxAttempt` (`:1376`), `NewsletterTestDelivery` (`:1322`), `NewsletterAdminAudit` (`:1316`). Plus 4 retention settings families in `.env.example`.
- **Analytics and privacy:** `AnalyticsDaily` (`:1396`), `AdminAuditEvent` (`:1412`), `PrivacySettings` (`:1430`), and the path allow-list (`backend/core/analytics.py`).
- **Date precision:** `CareerDates` adds 8 fields per date range (`:79-105`), `IdentitySection` uses `date_precision/year/month/day` (`:348`).
- **Taxonomy duplication:** Article `Category` and `Tag` (`:801-837`), Gallery `Album`, `GalleryCategory`, `GalleryTag` (`:972-996`), Career `SkillGroup` and `Skill`.
- **Credential verification:** `verification_status`, `verified_url`, `verified_at` (`:523-575`) plus an import pipeline (`import_credentials`, `review_import_manifest`, `import_biography_review`).
- **Media usage tracking:** `MediaUsage` (`:336`) plus `usage_count`/`references` in serializers, plus `cleanup_media_orphans` and `reconcile_media` commands.
- **Multi-profile capability:** `SiteProfile` supports many rows (`ProfileSlug` `:293`, FK from every child). The API now refuses a second profile, but the schema and all managers still assume a profile FK.
- **Admin security:** `AdminSession`, `AdminTwoFactor`, `AdminRecoveryCode`, BFF CSRF, internal secret, JWT, plus cache-based attempt budget. Mostly justified for a superuser, but the BFF + internal secret + JWT stack has three layers of auth for one user.

### 6.7 Duplicated or overlapping concepts

- **Identity vs Profile vs About:** `SiteProfile.bio` and `headline` (`models.py:266`), `IdentitySection` kinds (`:348`), `/about`, `/profile`, `/my-story`, `/journey`, `/philosophy`, `/vision` (same `identity-page.tsx` component, see §4.2). `/about` and `/profile` both show biography.
- **Writing vs Articles:** one `Article` model, two public APIs (`/public/writing/*` and `/public/articles/*`), two sets of pages (`/writing` and `/articles`). Two frontend libs (`public-writing.ts`, `public-articles.ts`).
- **Professional vs Editorial vs Projects:** `Initiative`, `Programme`, `TeachingResource`, `SpeakingEvent`, `MediaAppearance` (`:1083-1125`) vs `Influence`, `Service` (`:1132`, `:1157`) vs `Project` (`:643`). `Programme` is a child of `Initiative`; `TeachingResource` is a child of `Programme`.
- **Career organizations:** `CareerOrganization` FK plus `organization_name` text on Education and Experience (`:426`, `:453`) — two ways to name the same employer.
- **Public-page thinness:** `/initiatives`, `/teaching`, `/speaking`, `/media` render from one component; `/my-story`, `/journey`, `/philosophy`, `/vision` likewise. Empty or near-empty pages are possible when a kind has few items.

### 6.8 Silent-failure inventory

| Where | What happens | How the owner is told |
|---|---|---|
| Article `published`+`approved` without `publish_at` | Accepted; hidden (`models.py:895-909`) | Not told |
| Gallery asset private | Entry accepted; photo never shows | Not told; asset shows `private` in media list |
| Gallery entry without consent | Publishing raises (`models.py:1039-1040`) | Loud (validation error) |
| Gallery entry published, asset not public | Check exists (`gallery_views.py:162`) | Exact response not verified |
| Site settings not published/approved/due | Public site loses navigation; `/api/v1/public/site-settings/` 404; pages show fallback text | Not told in Studio; only the Readiness view (`content_views.py:477`) shows it |
| `SITE_PROFILE_SLUG` missing or wrong (frontend env) | `getPublicSite()` returns null; nav and wordmark disappear; pages show fallback | Not told |
| Identity section `is_private` | Hidden from public | Shown as private in Studio |
| Contact email delivery fails | 202 to visitor; `delivery_state='failed'` | Only in Inbox |
| `PUBLIC_SITE_URL` unset on backend | Sitemaps, feeds, llms return 503 | Not told |
| Backend slow (>3 s) or down | Articles/case studies/photos 404 + noindex; home/about soft-200 fallback | Not told |
| Article `noindex` set in Studio | Robots noindex on the page; sitemap/feed omit it | Visible only in the Studio field |
| Career organization not linked to a public item | Not shown on the public site | Not told (per prior investigation; not re-verified in this audit) |

---

## 7. SEO and AI discoverability audit

### 7.1 Crawl access

**robots.txt** — generated by `frontend/app/robots.ts` (dynamic, `connection()`). Rules, exactly as the code produces them:

```
User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/
Disallow: /newsletter
Disallow: /newsletter/

User-agent: OAI-SearchBot
User-agent: Claude-SearchBot
User-agent: Googlebot
Allow: /
Disallow: /admin
Disallow: /api/
Disallow: /newsletter
Disallow: /newsletter/

Sitemap: <NEXT_PUBLIC_SITE_URL>/sitemap.xml     (only if NEXT_PUBLIC_SITE_URL is valid)
```

- Preview: if `PREVIEW_NOINDEX` is true or `VERCEL_ENV=preview`, the file is `User-agent: *` / `Disallow: /` (`robots.ts`).
- Does it block public pages? **No**, except `/newsletter*` (which are noindex anyway) and `/api/*` (see resume issue in §7.1 below).

**Named user agents:**

| User agent | Status in robots.txt |
|---|---|
| Googlebot | **Explicitly allowed** (own group, same disallows) |
| Google-Extended | Not mentioned → allowed by `*` |
| Bingbot | Not mentioned → allowed by `*` |
| DuckDuckBot | Not mentioned → allowed by `*` |
| YandexBot | Not mentioned → allowed by `*` |
| Baiduspider | Not mentioned → allowed by `*` |
| Applebot | Not mentioned → allowed by `*` |
| Applebot-Extended | Not mentioned → allowed by `*` |
| GPTBot | Not mentioned → allowed by `*` |
| OAI-SearchBot | **Explicitly allowed** (own group) |
| ChatGPT-User | Not mentioned → allowed by `*` |
| ClaudeBot | Not mentioned → allowed by `*` |
| Claude-User | Not mentioned → allowed by `*` |
| Claude-SearchBot | **Explicitly allowed** (own group) |
| anthropic-ai | Not mentioned → allowed by `*` |
| PerplexityBot | Not mentioned → allowed by `*` |
| Perplexity-User | Not mentioned → allowed by `*` |
| CCBot | Not mentioned → allowed by `*` |
| Meta-ExternalAgent | Not mentioned → allowed by `*` |
| Bytespider | Not mentioned → allowed by `*` |
| Amazonbot | Not mentioned → allowed by `*` |
| cohere-ai | Not mentioned → allowed by `*` |

Other bot names in code: `OAI-SearchBot`, `Claude-SearchBot`, `Googlebot` (robots.ts). Backend analytics `_BOT_PATTERN` (`backend/core/analytics.py`) matches generic bot words but only excludes them from counting.

**Middleware, filters, walls and limits that could block crawlers:** none found for public GET pages. Backend middleware list (§3.6) has no UA or geo filter. No cookie wall, consent wall or auth wall on public pages. The newsletter panel and analytics beacon are non-blocking. **Gap:** `/search` and all public reads have no throttle, which is good for crawlers but unprotected against scraping.

**noindex / nofollow / X-Robots-Tag / robots metadata — where applied:**
- Admin: `app/(admin)/layout.tsx:4` (`robots: {index:false, follow:false}`), `app/(admin)/admin/layout.tsx:4` (`robots: nocache`), `app/(admin)/admin/preview/[id]/page.tsx:12`, Studio page metadata titles (no robots key).
- Public with noindex: `app/(public)/search/page.tsx:8`, `newsletter/page.tsx`, `newsletter/confirm/page.tsx`, `newsletter/unsubscribe/page.tsx`. Not-found branches: `articles/[slug]` (`index:false` when missing), `portfolio/[slug]`, `gallery/[slug]`. Per-article `noindex` flag: `articles/[slug]/page.tsx` (`robots: index false, follow true` when `seo.noindex`).
- Public with explicit index: `app/(public)/privacy/page.tsx` (`index:true`).
- Headers: `frontend/next.config.ts` sends `X-Robots-Tag: noindex, nofollow, noarchive` for `/admin/:path*`, `/api/admin/:path*`, `/api/studio/:path*`, `/api/media/:path*`, `/api/newsletter/:path*`, `/api/analytics`, **`/api/resume/:path*`** (public resume PDF — see below), and everything when `isPreviewDeployment`.
- Backend: `X-Robots-Tag: noindex, nofollow` on search responses (`search_views.py:48-85`), newsletter responses (`newsletter_views.py:311-658`), `private_response(noindex=True)` (`article_views.py:200-212`). None on public article, profile or portfolio JSON.
- **Public-page noindex confirmed only on admin, search, newsletter, not-found and per-article flagged branches.** The resume download is the one public asset that is noindexed.

**Is /admin and the API kept out of indexes?**
- `/admin`: robots `Disallow`, `noindex` metadata, `X-Robots-Tag` on `/admin/*`. Yes.
- Next BFF `/api/*`: `Disallow: /api/`. The BFF routes are not public content. Yes (except the resume issue below).
- **Django backend host:** no `robots.txt` served by Django (not found), no `X-Robots-Tag` on public JSON responses. The API is reachable on the Render host and would be crawlable if a crawler found it (no link from public HTML points there, to the best of the code read). The schema at `/api/v1/schema` is public. **NOT FOUND** as a backend crawl control.

**Resume PDF issue (serious):** `frontend/components/public/career-pages.tsx:94` links "Download approved PDF" to `/api/resume/<slug>`. That route is disallowed by `robots.ts` (`/api/`), returns `X-Robots-Tag: noindex, nofollow, noarchive` (`next.config.ts`, the `/api/resume/:path*` rule), and returns `Content-Disposition: inline` (`frontend/app/api/resume/[slug]/route.ts`). Result: the owner's approved CV is intentionally hidden from search and AI indexes, while the rest of the site is open. If that is not intended, it is a finding.

### 7.2 Server-rendered content

- **Most public content is server-rendered.** Identity, career, writing, gallery detail, portfolio detail, homepage and professional/editorial pages render their text in the initial response (server components).
- **Client-only content** (not in initial HTML by design or not verified): search results dialog (client fetch, `search-dialog.tsx:23`); newsletter forms; contact form (form itself is server-rendered, submission is client); `portfolio-grid.tsx` and `gallery-grid.tsx` and `certificate-gallery.tsx` are client components with filter/selection state. Whether every item is in the initial HTML was **not verified** by rendering the app.
- **Hidden behind interaction:** gallery lightbox (`gallery-grid.tsx:21` `selected` state); portfolio category/technology filters (`portfolio-grid.tsx:39-40`); credential filters (`certificate-gallery.tsx:8-12`); consent-gated video (`consent-video.tsx`, YouTube embed loads on click); print button; mobile nav `<details>` (content present in HTML, collapsed).
- **Status codes and HTML for failure modes:**

| Case | Status | HTML / metadata | Crawler effect |
|---|---|---|---|
| Unknown article / case study / photo (API returns 404) | **404** | `notFound()` page; metadata title "… not found", `robots: noindex` (articles, portfolio, gallery) | Correct for truly missing content |
| Article/case study/photo API timeout or 5xx | **404** | Same as above — indistinguishable from "missing" | **Harmful**: transient failure de-indexes |
| Unknown `/some-random-path` | **404** | `app/not-found.tsx` "Page not found." | Correct |
| Home API failure | **200** | `app/(public)/page.tsx:19` "Published information is not available right now." with default metadata | **Soft 404**: indexable empty page |
| About/profile API failure | **200** | `identity-page.tsx:63` "not available right now" | Soft 404 |
| Portfolio list failure | **200** | `portfolio-pages.tsx:80` "No approved case studies are available right now." | Soft 404 |
| Writing list failure | **200** | "No approved articles are available right now." (`writing/page.tsx:23`) | Soft 404 |
| Articles list failure | **200** | `article-pages.tsx:35` "No approved articles are available right now." | Soft 404 |
| Knowledge failure | **200** | "Published knowledge is currently unavailable." | Soft 404 |
| Site settings failure (`getPublicSite` null) | **200** | Whole shell without navigation (`shell.tsx` filters `NAVIGATION` by `site?.navigation`), wordmark "Home" | Degraded pages across the site |
| Public route render error | depends | `app/(public)/error.tsx` "This page is unavailable." | Status depends on Next.js streaming behaviour; not verified |

- **Caching and freshness:** dynamic on every request (`connection()` + `no-store`). A newly published article is visible on the next request, with no cache delay (code-inferred). Trade-off: every crawl hits Django. `revalidatePublicAfterWrite` (`frontend/lib/public-revalidation.ts`) calls `revalidatePath` and `revalidateTag` on fixed paths and tags (`public:article` etc.), but no `cacheTag`, `unstable_cache` or `"use cache"` usage was found in the code, so these invalidations have no cached targets to clear (see §8).
- **Duplicate upstream calls:** `articles/[slug]` calls `getReadingArticle` in `generateMetadata` and again in `ArticleDetail`. Next.js may memoise identical GET `fetch` calls within one render; **not verified**.

### 7.3 Sitemaps and discovery

- **`/sitemap.xml`** exists as a route handler (`frontend/app/sitemap.xml/route.ts`) returning a `<sitemapindex>` with four child sitemaps `/sitemaps/pages.xml`, `articles.xml`, `projects.xml`, `gallery.xml`. It is dynamic (`connection()`).
- **Child sitemaps** (`frontend/app/sitemaps/[name]/route.ts`): entries come from the backend discovery endpoint (`/api/v1/public/discovery/<slug>`, up to 5000 rows per kind). `<lastmod>` is set for article/project/gallery records only. **`pages.xml` has no `<lastmod>`.** `pages.xml` contains `/`, `/profile`, `/knowledge` plus the `NAVIGATION` items that the backend lists for the site. **Not included:** `/journey`, `/vision`, `/philosophy`, `/my-story`, `/search`, `/privacy`, `/newsletter*`, `/resume` (only if in nav; nav-driven).
- **Sitemap in robots.txt:** yes, when `NEXT_PUBLIC_SITE_URL` is valid.
- **Image sitemap:** NOT FOUND.
- **Sitemap index for large sites:** present (four children), no pagination within children (5000 cap).
- **Sitemap availability:** returns **503** when the backend discovery is unavailable or `PUBLIC_SITE_URL` is unset (`backend/core/knowledge_views.py:33-50` returns 503 `Public discovery is not configured.` when `PUBLIC_SITE_URL` is missing).
- **RSS / Atom / JSON feeds:** `/feed.xml` (RSS 2.0, 100 most recent articles, `frontend/app/feed.xml/route.ts`); `/feed.json` route exists (**not opened**). **`<link rel="alternate">` in `<head>` to any feed: NOT FOUND** (root `layout.tsx` and `lib/seo.ts` `pageMetadata` contain no `alternates.types`).
- **llms.txt / llms-full.txt:** **present** — `frontend/app/llms.txt/route.ts` and `frontend/app/llms-full.txt/route.ts` via `frontend/lib/llms.ts` (`llmsDocument`): title, headline summary, links to Profile/Knowledge/Articles/Portfolio/Gallery; full version adds biography and up to 100 entries per kind with summaries (500 char cap).
- **Internal linking:** every nav item is an `<a>` via Next `<Link>` (`navigation.tsx`), so no JS-only links for navigation. **Orphans:** `/journey`, `/vision`, `/philosophy`, `/my-story` are not in `NAVIGATION` (`lib/public-site.ts`), so they have no header or footer link (they may be linked from body copy; not verified). `/knowledge` and `/profile` are not in nav either (`/knowledge` is in sitemap and llms). **Breadcrumbs:** only as JSON-LD (article, gallery, portfolio); no visible breadcrumb UI on those pages was confirmed (article header shows kicker only).

### 7.4 Metadata per page

- **`<html lang="en">`:** present (`frontend/app/layout.tsx:28-33`).
- **Root metadata:** `title: "Personal website"`, `description: "A personal website."` (`layout.tsx:18-21`). Generic; not the owner's name. `metadataBase` from `NEXT_PUBLIC_SITE_URL` (present).
- **Title pattern:** no template. Titles are bare (`"About"`, `"Articles"`, `"Gallery"`). Dynamic titles on `/profile` (`"<name> — Profile"`), articles (`meta_title` or title), portfolio, gallery (title).
- **Meta description:** present on article detail (`meta_description` or excerpt), gallery detail (`caption || story`), portfolio detail (`summary`), profile (`headline || description`). **Missing** on all list and most static pages (`pageMetadata("About","/about")` passes no description, `frontend/lib/seo.ts`).
- **Canonical:** present on all pages via `pageMetadata` (`alternates.canonical`, built from `NEXT_PUBLIC_SITE_URL`). Article canonical can be overridden by `canonical_url`. No canonical for paginated or filtered variants (`/writing?…`); NOT FOUND.
- **Open Graph:** `pageMetadata` sets `og:type=website`, `og:title`, `og:url`, `og:description` when provided (`frontend/lib/seo.ts`). `og:image` only on article (with cover), gallery detail, portfolio detail. **No default OG image** for any page. **Dynamic OG image generation (`opengraph-image.tsx`, `next/og`): NOT FOUND.**
- **Twitter / X cards:** `twitter: {card:"summary"}` by default (`seo.ts`), `summary_large_image` where an image exists.
- **Favicon / app icons:** `frontend/app/favicon.ico` only. **Apple touch icon, icon sizes, web manifest, `theme-color`: NOT FOUND.** `frontend/public/` is empty.
- **hreflang:** NOT FOUND (single-language site; `lang="en"` only).
- **Robots meta:** see §7.1.
- **Title/description uniqueness:** unique per article, case study, photo, profile; generic and repeated on lists and static pages.

### 7.5 Structured data (JSON-LD)

JSON-LD is emitted through `components/public/json-ld.tsx` (escapes `<` as `<`).

| Page | Types emitted | Notes |
|---|---|---|
| `/` | `WebSite` (`@id` `#website`, `name`, `url`, `author` → Person `@id` if name matches) | No `SearchAction` (NOT FOUND) |
| `/profile` | `ProfilePage` with `mainEntity: Person` (`personSchema`: `name`, `url`, `description`, `image` (portrait), `sameAs` (social links), `alumniOf` (education), `hasCredential` (credentials and qualifications), `hasOccupation`, `worksFor` (current roles), `knowsAbout` (skills), `contactPoint` (only if show-email enabled), `subjectOf` (works) | Strongest entity page. Empty arrays are omitted, which is good. Source: `frontend/lib/seo.ts`, `backend/core/seo_views.py` |
| `/articles/[slug]` | `Article` (`headline`, `description` = excerpt, `url`, `datePublished`, `author` Person, `image`, `mainEntityOfPage`); `BreadcrumbList` (Home → Articles → title) | `description` can be an empty string (excerpt optional). **No `dateModified`** (NOT FOUND). Article type used for "BlogPosting" purposes |
| `/gallery/[slug]` | `ImageObject` (`contentUrl`, `name`, `description`, `width`, `height`); `BreadcrumbList` | Good |
| `/portfolio/[slug]` | `SoftwareApplication` (software/web_app/mobile_app), `WebSite` (classification website), or `CreativeWork`; `BreadcrumbList` | `WebSite` for a case study is a type mismatch (it describes the site, not a project page); `description` can be empty |

Not found anywhere in the code: `Organization` as a top-level entity (only nested inside Person), `Course`/`EducationalOccupationalProgram` (teaching), `Event` (speaking), `VideoObject` (media), `ImageGallery`, `CollectionPage`/`ItemList` (list pages), `SearchAction`, `dateModified`, `BlogPosting` (uses `Article`).

Consistency: the Person `@id` is `${canonical('/profile')}#person` and is reused by article author and WebSite author, which is consistent. `contact_email` in schema depends on the visibility flag. Any `description: ""` is an empty field.

### 7.6 On-page and content quality

- **Headings:** most public pages have exactly one `<h1>` in the page component. Multiple `<h1>` occurrences in code: `components/public/identity-page.tsx` (2), `portfolio-pages.tsx` (3), `article-pages.tsx` (3), `career-pages.tsx` (2). These may be alternative branches (fallback vs. content); not verified in rendered output. Article body headings are demoted: `h1` inside the body becomes `h2` (`article-pages.tsx:63`).
- **Semantics:** `<header>`, `<nav aria-label>`, `<main id="main-content">`, `<footer>`, `<article>`, `<section>`, `<time dateTime>` are used (`shell.tsx`, `article-pages.tsx:79-81`). Skip link present (`shell.tsx`).
- **Images:** alt text is required by the backend (`MediaAsset.alt`, ≤250; `media_views.py:44-52`), so it is supplied by the owner, not hard-coded. `next/image` is used with explicit `width`/`height` and `priority` for hero images (`article-pages.tsx:16`, `:84`). Image host restricted to Cloudinary (`next.config.ts` `remotePatterns`). **Descriptive filenames: NOT FOUND** (Cloudinary public_id is random hex, `media_services.py:56`). **AVIF: not generated by backend**; delivery format depends on Cloudinary transforms (not in code; NOT FOUND).
- **URL structure:** slugs (SlugField, max 120) for profile, articles, projects, gallery, etc. Lowercase, hyphenated. No trailing-slash config (Next default). **301 redirects for slug changes: NOT FOUND** (`next.config.ts` has no `redirects()`; `ProfileSlug.ever_published` `models.py:293` and `ArticleRevision.slug` keep history but no route uses it). `PUBLIC_CACHE_TAGS` includes `public:slug-redirects` (`lib/public-revalidation.ts`) with no redirect implementation.
- **Pagination and filters:** the article list branch calls `notFound()` when a `page` parameter is present (`article-pages.tsx:34`), so pagination is not supported there. The writing list uses query params (`WritingQuery`) and client-side filters on portfolio/gallery. Canonicals for query variants: NOT FOUND.
- **Duplicate content:** `/writing` vs `/articles` (same articles, two URL sets); `/initiatives`, `/teaching`, `/speaking`, `/media` (same template); `/my-story`, `/journey`, `/philosophy`, `/vision`, `/about`, `/profile` (same template, overlapping text); `/knowledge` (link list).
- **E-E-A-T signals:** Person JSON-LD and `/profile` page exist; article author name is shown (`By {article.author}`), date shown with `<time>`; credentials have optional verification links (`verified_url` with `safeExternalUrl`, `career-pages.tsx:41`, `:53`). No "last updated" date shown; no `dateModified`. No author bio box on articles (not found in `article-pages.tsx` reads).

### 7.7 Performance and technical health

- **Fonts:** `next/font/google` (Geist, Geist Mono) plus `@fontsource-variable` for Inter, Montserrat, Playfair Display imported in `app/layout.tsx`. That is 5 families, two loading mechanisms. Font-display / preload strategy: not configured explicitly.
- **Images:** `next/image` with Cloudinary remote patterns; `priority` on article hero. Lazy-loading defaults. No `sizes` review done.
- **JS weight:** Tiptap (rich text) is used only in Studio, but `rich-text-editor.tsx` is a client component imported only by admin editors (not public). Public client components: 11 (see §4.5). `motion` dependency — usage on public pages not verified.
- **Third-party scripts on public pages:** none found (no GA, GTM, Meta pixel). Analytics beacon is first-party (`/api/analytics`), fire-and-forget in `useEffect`, so it does not block rendering. YouTube embeds are click-to-play via `consent-video.tsx` (`youtube-nocookie.com`).
- **Core Web Vitals risk:** every public page waits for at least one backend round-trip before first byte (`getPublicSite` in layout + page-specific fetch). Default timeout is 3 s. Free Render plan (`render.yaml`) may sleep when idle (provider policy, not verified). Both point to slow TTFB and LCP. No CDN caching for HTML.
- **HTTPS / HSTS:** backend HSTS 1 year, includeSubDomains, `SECURE_SSL_REDIRECT` when not `DEBUG`; frontend HSTS in production `max-age=31536000; includeSubDomains` (`next.config.ts`). Preload not set.
- **www vs apex, trailing-slash redirects:** NOT FOUND in code (no `redirects()`, no `vercel.json` redirects). Depends on Vercel domain settings (not in repo).
- **Custom 404:** `app/not-found.tsx` (returns 404 status by default in App Router). **Custom 500:** `app/error.tsx` and `app/(public)/error.tsx` exist; the HTTP status they return is not verified.
- **Security headers (frontend):** CSP (default-src self; script-src self + unsafe-inline; img-src includes `res.cloudinary.com`; frame-src YouTube nocookie; `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Frame-Options: DENY` (`next.config.ts`).
- **Analytics rendering impact:** beacon is client-side and non-blocking (see above).

### 7.8 SEO scorecard

| Area | Rating | Single most important fix |
|---|---|---|
| 7.1 Crawl access | **Needs work** | Allow `/api/resume/*` (or serve the PDF from a crawlable `/resume.pdf` URL) and decide intentionally about indexing the approved CV. |
| 7.2 Server-rendered content and failure handling | **Missing** (for failure handling) / Good (for rendering) | Stop returning 404 + `noindex` on transient upstream failures: return 503 with `Retry-After` (or keep last-known-good content) so crawlers retry instead of de-indexing. |
| 7.3 Sitemaps and discovery | **Needs work** | Add `<link rel="alternate" type="application/rss+xml">` in the root head; add `lastmod` to `pages.xml`; include all public pages (or remove dead `/work`). |
| 7.4 Metadata per page | **Needs work** | Replace root title/description ("Personal website") with the owner's name and a real description; add a default OG image and icons (`frontend/public/` is empty); add meta descriptions to list and static pages. |
| 7.5 Structured data | **Partial** (good on profile/article/gallery) | Add `dateModified` to `Article` JSON-LD and fix `WebSite` used for case studies (use `CreativeWork`/`SoftwareApplication` only); add `SearchAction` to the home `WebSite`. |
| 7.6 On-page and content quality | **Needs work** | Consolidate `/writing` and `/articles` into one URL set with 301 redirects; add a slug-change redirect table; give images descriptive public IDs or filenames. |
| 7.7 Performance and technical health | **Needs work** | Remove duplicate font loading; add an explicit www/apex and trailing-slash policy; reduce the 3 s public-read dependency (cache last-good payload) so cold starts do not produce fallbacks. |
| 7.8 Overall | **Needs work** | Fix the failure-mode status codes first (7.2), then the discovery links and metadata. |

---

## 8. Code health

- **Dead or unused code candidates**
  - `NAVIGATION` entry `work` → `/work` (`frontend/lib/public-site.ts:15`): no route exists; backend never emits `work` (`backend/core/content_views.py:74-100`; `serializers.py:96` lists it as a valid choice only).
  - `PublicationInvalidationEvent` (`backend/core/models.py:234-257`): written on every relevant save; the only reader is `publication_event_status` (`management/commands/publication_event_status.py`), which counts rows. No worker marks events `completed`, so pending rows accumulate. This is a write-only outbox.
  - `PUBLIC_CACHE_TAGS` and `revalidateTag` calls (`frontend/lib/public-revalidation.ts:30-42`): no `cacheTag`, `unstable_cache` or `"use cache"` usage exists in `frontend/app`, `frontend/lib`, `frontend/components` (grep). The tags therefore clear nothing.
  - `public:slug-redirects` tag and `ProfileSlug` history: no redirect implementation.
  - Duplicate public article APIs (`/public/writing/*` and `/public/articles/*`) and `frontend/lib/public-writing.ts` / `public-articles.ts`.
  - Public `instant = false` export on many page files (e.g., `app/(public)/page.tsx:5`, `articles/[slug]/page.tsx:9`). Purpose not verified; appears to be a non-standard export.
  - `frontend/app/(admin)/admin/design-system/page.tsx` and its nav entry: developer tool exposed in the owner's Studio sidebar.
- **TODO / FIXME / XXX / HACK:** **0** matches in `backend/core`, `backend/config`, `frontend/app`, `frontend/components`, `frontend/lib`.
- **Hard-coded personal text in code:** `backend/core/views.py` `root()` returns the owner's full name; "Personal website" / "A personal website." in `layout.tsx` and `shell.tsx`; `backend/config/settings.py` header comment references Django 6.0.2 (requirements say 6.1.3).
- **Configuration inconsistencies:**
  - Admin access token lifetime: `settings.py:259` default 60 min; `authentication.py:27` fallback 15 min; BFF cookie 15 min. Effective default is 60 min for the server token while the browser cookie is 15 min (the cookie refreshes).
  - `ADMIN_*` token variables are not in `backend/.env.example` (§2.4).
  - `ANALYTICS_ENABLED` default True (`settings.py:245`) vs False in `render.yaml` (intentional by blueprint).
- **Duplicated font stacks** (`app/layout.tsx`): Geist via `next/font` and three families via `@fontsource`.
- **Risky patterns**
  - Public reads fail closed to 404 with `noindex` (§7.2).
  - Contact endpoint returns 202 even when delivery fails (§5e) — intentional for spam resistance, but the owner is not notified.
  - `notify()` calls the email provider synchronously in the request (`contact_views.py:61-96`) with up to 10 s wait.
  - Login and 2FA attempt budgets use Django cache, which is per process unless a shared cache is configured (`auth_views.py:83-90`). Not verified what cache backend is used in production.
  - `frontend/lib/admin-auth.ts` uses `Buffer` and `timingSafeEqual` correctly; no issue found.
  - `Article.clean()` accepts `published` without `publish_at` (§3.3 #12).
  - Media visibility immutable after upload, with a UI promise of a feature that does not exist (`media-library.tsx:206`).
- **Test coverage overview (not executed in this audit):** 39 backend `test_*.py` modules covering publishing, identity, career, portfolio, writing, gallery, newsletter (acceptance, operations, privacy, reliability, rich text, studio, subscription), permissions matrix, schema, SEO (`test_seo.py`), discovery (`test_discovery.py`), search, security, media, contact, analytics. Frontend: 8 unit-test files (`frontend/tests/unit/`) and 7 e2e specs (`frontend/tests/e2e/specs/`) covering admin login, public navigation, search and publication freshness, gallery upload, article lifecycle, portfolio edit, contact and newsletter. Coverage of the Studio career, professional and editorial editors is not visible in the file names.
- **Dependency concerns:** `motion` ^14 and Tiptap 3.x are current; `openapi-typescript` 7.13 is dev-only. `server-only` package used for guarding server modules (good). Pinned `next` 16.4.6 and `react` 19.3.0 exact. Nothing obviously outdated was found from `package.json`; no vulnerability scan was run.
- **Backend Python dependencies:** pinned as ranges (`>=`, `<`). Django 6.1.3 pinned exactly. No lockfile for Python (`requirements.txt` only).
- **Previously reported test state (from the prior session, not re-run here):** the full backend suite was not green in that worktree (pre-existing SiteSettings fixture errors and two failures reproduced on clean HEAD). The current audit does not change that status.
- **Repo hygiene:** `backend/venv/`, `backend/staticfiles/`, `backend/.coverage`, `frontend/tsconfig.tsbuildinfo` are artifacts present in the tree (git-ignored for `venv`/`staticfiles`/`.env`; `.coverage` and `tsbuildinfo` not in `.gitignore`).

---

## 9. Open questions

1. **Production domain and canonical origin.** What is the final `NEXT_PUBLIC_SITE_URL` (and `PUBLIC_SITE_URL` on the backend)? Sitemaps, feeds, llms and JSON-LD all depend on these values.
2. **Is `PUBLIC_SITE_URL` set on the Render backend?** If not, `/sitemap.xml`, feeds, llms and discovery return 503.
3. **Is `SITE_PROFILE_SLUG` set on the Vercel project and does it match a published profile?**
4. **Hosting plan:** is the backend staying on Render free? If so, what is the acceptable cold-start budget before the 3 s timeout fallback triggers?
5. **Should the approved resume PDF be indexed?** Current code deliberately hides it (`/api/`, noindex). Confirm intent.
6. **Google Search Console, Bing Webmaster Tools, Yandex/Baidu webmaster tools:** are properties set up? Are sitemaps submitted?
7. **Cloudflare or Vercel firewall / bot protection:** are any enabled on the production domain? (Not in repo.)
8. **Which AI crawler policy is desired?** Currently all non-named bots are allowed. Confirm whether training crawlers (GPTBot, ClaudeBot, Google-Extended, CCBot, Bytespider etc.) should be allowed, and whether `llms.txt` should stay public.
9. **Is `/work` intended?** It is in the nav key list but has no route.
10. **Keep `/journey`, `/vision`, `/philosophy`, `/my-story`?** Are they intentionally unlinked (orphaned) or should they be in the nav?
11. **Consolidate `/writing` and `/articles`?** Which URL set should be canonical, and should the other 301?
12. **Newsletter:** keep the feature (currently disabled by default) or retire the 13-table stack?
13. **Single-profile policy:** should the schema be simplified (drop profile FK on child tables), or is multi-profile still a future need?
14. **Gallery visibility:** should uploads default to Public for gallery use, or should a visibility-change endpoint be added? The UI text (`media-library.tsx:206`) assumes one exists.
15. **Should `Article` require `publish_at` on publish?** (Currently silently hidden if absent.)
16. **Backend cache backend in production:** is the attempt budget for 2FA backed by a shared cache (Redis/DB) or per-process memory?
17. **Analytics:** is `ANALYTICS_ENABLED` meant to be on in production (default True in code, False in Render blueprint)?
18. **Owner-facing alerts:** should failed contact deliveries and invisible-content states (missing `publish_at`, private gallery assets, missing site settings) notify the owner?
19. **Backend API exposure:** should the Render host's `/api/v1/public/*` and `/api/v1/schema` be publicly reachable, or behind the frontend only?
20. **Data retention and backups:** backup/restore procedures are documented in `docs/backup-restore.md` (not opened); confirm they match the production database.

---

## 10. Appendix

### 10.1 Backend files

- Config: `backend/config/settings.py`, `backend/config/urls.py`, `backend/config/wsgi.py`, `backend/config/asgi.py`, `backend/config/test_settings.py`, `backend/config/postgres_test_settings.py`
- Models: `backend/core/models.py`
- URL config: `backend/core/urls.py`
- Views: `backend/core/views.py`, `auth_views.py`, `content_views.py`, `identity_views.py`, `career_views.py`, `portfolio_views.py`, `article_views.py`, `gallery_views.py`, `professional_views.py`, `influences_views.py`, `contact_views.py`, `newsletter_views.py`, `media_views.py`, `analytics_views.py`, `home_views.py`, `search_views.py`, `seo_views.py`, `knowledge_views.py`
- Services and helpers: `content_services.py`, `article_services.py`, `career_services.py`, `portfolio_services.py`, `delete_services.py`, `media_services.py`, `newsletter_*.py` (campaigns, config, outbox, provider, rendering, retention), `rich_text.py`, `validation.py`, `errors.py`, `middleware.py`, `permissions.py`, `authentication.py`, `totp.py`, `analytics.py`, `checks.py`
- Serializers: `serializers.py`, `article_serializers.py`, `career_serializers.py`, `portfolio_serializers.py`
- Management commands: `apply_analytics_retention`, `apply_newsletter_retention`, `check_newsletter_config`, `cleanup_media_orphans`, `import_biography_review`, `import_credentials`, `process_newsletter_campaigns`, `process_newsletter_outbox`, `publication_event_status`, `reconcile_media`, `review_import_manifest`
- Migrations: 27 files under `backend/core/migrations/` (`0001` … `0027`; not opened individually)
- Tests: `backend/tests/` — `test_analytics`, `test_api`, `test_auth`, `test_biography_review_import`, `test_career`, `test_ci_leakage`, `test_ci_permissions`, `test_ci_providers`, `test_ci_schema`, `test_contact`, `test_content`, `test_discovery`, `test_editorial`, `test_gallery`, `test_home`, `test_identity`, `test_import_manifest`, `test_media`, `test_newsletter_*` (8), `test_performance`, `test_permanent_delete`, `test_portfolio`, `test_professional`, `test_publication_consistency`, `test_publication_events`, `test_search`, `test_security`, `test_seo`, `test_settings`, `test_social_contact`, `test_studio`, `test_writing`; plus `integration_auth.py`, `integration_bff.py`, `restore_drill.py`.

### 10.2 Frontend app routes

**Public (`frontend/app/(public)/`)**: `/` (page.tsx), `/about`, `/articles`, `/articles/[slug]`, `/articles/category/[slug]`, `/articles/tag/[slug]`, `/certifications`, `/contact`, `/education`, `/experience`, `/gallery`, `/gallery/[slug]`, `/influences`, `/initiatives`, `/journey`, `/knowledge`, `/media`, `/my-story`, `/newsletter`, `/newsletter/confirm`, `/newsletter/unsubscribe`, `/philosophy`, `/portfolio`, `/portfolio/[slug]`, `/privacy`, `/profile`, `/resume`, `/search`, `/services`, `/skills`, `/speaking`, `/teaching`, `/vision`, `/writing`; plus `layout.tsx`, `error.tsx`.

**Studio (`frontend/app/(admin)/admin/`)**: `/admin` (sign-in), `/admin/design-system`, `/admin/preview/[id]`, `(studio)/dashboard`, `(studio)/profiles`, `(studio)/profiles/[id]`, `(studio)/profiles/[id]/identity`, `(studio)/profiles/[id]/career`, `(studio)/profiles/[id]/portfolio`, `(studio)/profiles/[id]/social-links`, `(studio)/writing`, `(studio)/writing/new`, `(studio)/writing/[id]`, `(studio)/gallery`, `(studio)/professional`, `(studio)/editorial`, `(studio)/inbox`, `(studio)/newsletter`, `(studio)/newsletter/subscribers`, `(studio)/newsletter/campaigns`, `(studio)/newsletter/campaigns/new`, `(studio)/newsletter/campaigns/[id]`, `(studio)/newsletter/delivery-reports`, `(studio)/newsletter/suppression`, `(studio)/newsletter/settings`, `(studio)/analytics`, `(studio)/privacy`, `(studio)/security`; plus layouts `(admin)/layout.tsx`, `admin/layout.tsx`, `(studio)/layout.tsx`, `(studio)/newsletter/layout.tsx`, `loading.tsx`, `error.tsx`.

**API route handlers (`frontend/app/api/`)**: `admin/[action]`, `admin/security`, `analytics`, `contact`, `health/[check]`, `media`, `media/[id]`, `newsletter/[action]`, `resume/[slug]`, `search`, `site-settings/[slug]`, `studio/[resource]`, `studio/[resource]/[id]`, `studio/career/import`, `studio/newsletter-export`, `studio/portfolio/projects/[id]/preview`, `studio/writing/articles/[id]/{autosave,draft,preview,publish,restore,revisions}` (22 `route.ts` files in total).

### 10.3 SEO-related files

- Robots: `frontend/app/robots.ts`
- Sitemaps: `frontend/app/sitemap.xml/route.ts`, `frontend/app/sitemaps/[name]/route.ts`
- Feeds: `frontend/app/feed.xml/route.ts`, `frontend/app/feed.json/route.ts` (not opened)
- LLM files: `frontend/app/llms.txt/route.ts`, `frontend/app/llms-full.txt/route.ts`, `frontend/lib/llms.ts`
- Metadata helpers: `frontend/lib/seo.ts` (`pageMetadata`, `canonical`, `siteOrigin`, `getStructuredIdentity`, `personSchema`)
- Root metadata: `frontend/app/layout.tsx`
- JSON-LD component: `frontend/components/public/json-ld.tsx`
- JSON-LD call sites: `frontend/app/(public)/page.tsx`, `profile/page.tsx`, `articles/[slug]/page.tsx`, `gallery/[slug]/page.tsx`, `portfolio/[slug]/page.tsx`
- Discovery data: `frontend/lib/discovery.ts`, `frontend/lib/public-site.ts` (`NAVIGATION`)
- Headers and CSP: `frontend/next.config.ts`
- Not-found and error: `frontend/app/not-found.tsx`, `frontend/app/error.tsx`, `frontend/app/(public)/error.tsx`
- Public icons and manifest: `frontend/app/favicon.ico` (only); `frontend/public/` (empty)
- OG image generation: NOT FOUND (`opengraph-image.*`, `twitter-image.*`, `next/og`)
- Backend SEO data: `backend/core/seo_views.py` (structured identity), `backend/core/knowledge_views.py` (discovery), `backend/core/search_views.py` (noindex headers)
- Backend tests: `backend/tests/test_seo.py`, `backend/tests/test_discovery.py`
- Docs: `docs/seo-production.md`, `docs/discovery-feeds.md` (listed; the first few lines of `seo-production.md` were read for setup notes only)
- Frontend verification scripts: `frontend/scripts/verify-seo-html.mjs`, `frontend/scripts/verify-discovery.py`, `frontend/scripts/check-canonical-origin.mjs` (not opened)
