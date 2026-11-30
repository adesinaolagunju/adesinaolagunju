# How this app works — public site and admin Studio

This is an orientation guide for the whole application: what runs where, how a public page is built, how the admin Studio works, and where to look when something breaks. It describes the current implementation; it is not a deployment runbook and does not claim production readiness.

Related documents: `docs/architecture.md` (system overview), `docs/operations.md` (runbooks), `docs/data-classification.md` (visibility rules), `docs/publishing-workflow.md` (draft → publish), `docs/production-launch.md` (owner-gated live steps).

---

## 1. The two applications

The repository contains two separate applications that run side by side.

| Application | Location | Role |
| --- | --- | --- |
| **Django + DRF** | `backend/` | Owns data, models, publication rules, permissions, sanitization, audit, and all real API endpoints. |
| **Next.js App Router** | `frontend/` | Serves the public website and the admin Studio UI, and runs a same-origin Backend-For-Frontend (BFF) proxy layer. |

```text
Browser
  │
  │  same origin (http://localhost:3000)
  ▼
Next.js (frontend/)
  ├── Public pages        → server-side fetch → Django public API
  ├── Admin Studio pages  → same-origin BFF routes → Django admin API (internal auth + JWT)
  ├── BFF route handlers  → /api/admin/*, /api/studio/*, /api/contact, /api/newsletter/*, ...
  └── Discovery routes    → /sitemap.xml, /feed.xml, /robots.txt, /llms.txt
        │
        │  server-to-server (BACKEND_URL, http://localhost:8000)
        ▼
Django (backend/)
  ├── /api/v1/public/*    public read APIs + contact/newsletter/analytics submissions
  ├── /api/v1/admin/*     internal-only admin APIs
  └── Database            PostgreSQL via DATABASE_URL (SQLite only in test settings)
```

Key principle: **the Next.js layer is not the security boundary.** Django independently enforces authentication, authorization, publication gates, and data filtering. The BFF adds same-origin/CSRF checks and allowlisting, but every admin request is still verified by Django.

---

## 2. How the public site works

### 2.1 Request flow

Example: a visitor opens `/` (homepage).

1. Next.js renders the public route `frontend/app/(public)/page.tsx`.
2. The page calls `getHomepage()` in `frontend/lib/public-home.ts`. This runs on the **server**, not in the browser.
3. It calls Django at `BACKEND_URL + /api/v1/public/homepage` with `cache: "no-store"`.
4. Django's `PublicHomepageView` builds a homepage from approved, published content.
5. Next.js renders the returned data into the page HTML.
6. If Django returns an error/404 or is unreachable, `getHomepage()` returns `null` and the page shows the neutral "Published information is not available right now" fallback.

Other public pages follow the same pattern through helpers such as `lib/public-site.ts`, `lib/public-articles.ts`, `lib/public-portfolio.ts`, `lib/public-gallery.ts`, `lib/public-writing.ts`, `lib/public-career.ts`, `lib/public-identity.ts`, and `lib/public-search.ts`.

### 2.2 The publication gate (why content can be missing)

Most content models share a `Publication` base with:

- `status` — `draft`, `published`, `archived`
- `approved` — boolean
- `publish_at` — scheduled UTC time (nullable)
- `owner`

The public managers only return records where:

```text
status = published
AND approved = true
AND publish_at <= now
```

Child content additionally needs its parent to be public:

- profile-dependent content needs a **published/approved/due** profile
- social links need public settings with social links enabled
- gallery entries need consent and a public-ready image
- identity sections additionally need `is_private = false`

This is why an endpoint can be correctly implemented and still return **404** — the data exists but is not publicly visible yet. The homepage is a common example: `PublicHomepageView` raises 404 when there is no public profile or no public site settings.

### 2.3 Public routes

Public pages live under `frontend/app/(public)/`, for example:

- `/` homepage
- `/about`, `/my-story`, `/journey`, `/philosophy`, `/vision`, `/profile`
- `/experience`, `/education`, `/skills`, `/certifications`, `/resume`
- `/portfolio`, `/portfolio/[slug]`
- `/writing`, `/articles`, `/articles/[slug]`, categories and tags
- `/gallery`, `/gallery/[slug]`
- `/initiatives`, `/teaching`, `/speaking`, `/media`, `/influences`, `/services`
- `/contact`, `/newsletter`, `/newsletter/confirm`, `/newsletter/unsubscribe`
- `/search`, `/privacy`, `/knowledge`

Discovery routes are served by Next.js route handlers: `/robots.txt`, `/sitemap.xml`, `/sitemaps/[name]`, `/feed.xml`, `/feed.json`, `/llms.txt`, `/llms-full.txt`.

Public form submissions do not call Django from the browser directly:

- Contact: browser → `/api/contact` (Next BFF) → Django `POST /api/v1/public/contact`
- Newsletter: browser → `/api/newsletter/[action]` → Django public newsletter endpoints
- Analytics: browser → `/api/analytics` → Django ingest endpoint (when enabled)

### 2.4 Navigation and settings

The public shell (`frontend/components/public/shell.tsx`) is built from `getPublicSite()` (`lib/public-site.ts`), which calls `GET /api/v1/public/site-settings/<slug>`.

- `SITE_PROFILE_SLUG` tells the frontend which profile to use.
- Navigation links appear only for sections that have public content.
- If settings or the backend are unavailable, the shell falls back to a neutral Home wordmark and omits content-dependent navigation.

The public pages opt out of Next.js instant-navigation validation (`export const instant = false`) because they fetch request-time data. This is intentional: the site always reflects current publication state rather than a stale build cache.

---

## 3. How the admin Studio works

### 3.1 One entry point

`/admin` is the only administrator entry point. There is no public signup or password reset. A superuser must be created deliberately on the target database:

```bash
cd backend
python manage.py createsuperuser
```

### 3.2 Login flow (browser → Next BFF → Django)

```text
Browser
  1. GET  /api/admin/csrf
     → Next creates an HttpOnly CSRF cookie and returns the token in JSON
  2. POST /api/admin/login  (Origin + X-CSRF-Token + {username,password})
     → Next checks exact Origin and CSRF
     → Next calls Django POST /api/v1/admin/auth/login
        with header X-Internal-Auth: <INTERNAL_AUTH_SECRET>
  3. Django verifies the internal secret, credentials, active superuser, optional TOTP
     → returns short-lived access JWT + rotating refresh JWT
  4. Next stores them in HttpOnly, host-only, SameSite=Lax cookies
     → browser never sees the tokens or a trusted role claim
```

Subsequent admin requests go through the same BFF and carry:

- the access token from the HttpOnly cookie as `Authorization: Bearer ...`
- `X-Internal-Auth` from the Next **server** environment
- exact `Origin` + CSRF token for mutations

Django re-checks everything on every request: internal boundary, JWT signature, revocable session, active-superuser permission.

### 3.3 Admin route groups

Admin pages live under `frontend/app/(admin)/admin/`:

- `/admin` sign-in
- `/admin/dashboard` overview
- `/admin/profiles`, `/admin/profiles/[id]`, plus identity/career/portfolio tabs
- `/admin/writing`, `/admin/writing/new`, `/admin/writing/[id]`
- `/admin/gallery`, `/admin/professional`, `/admin/editorial`
- `/admin/inbox` contact messages
- `/admin/newsletter/*` subscribers, campaigns, delivery reports, settings, suppression
- `/admin/analytics`, `/admin/privacy`, `/admin/security`
- `/admin/design-system`, `/admin/preview/[id]`

Admin UI talks only to allowlisted BFF routes:

- `/api/admin/*` for auth/security/csrf
- `/api/studio/*` for content operations (profiles, career, portfolio, writing, gallery, professional, editorial, media, newsletter export)
- Specific workflow routes such as `/api/studio/writing/articles/[id]/{draft,publish,autosave,preview,revisions,restore}`

### 3.4 Studio editing model

- The Studio shell stays hidden until `/api/admin/me` succeeds.
- Mutations include the record's original revision; a stale edit returns `409` instead of overwriting newer content.
- Archiving is a soft delete; permanent deletion is not implemented for most content.
- Writing uses canonical rich-text JSON with server-side sanitization; previews are private and `no-store`.
- Security settings support optional TOTP enrollment and one-time recovery codes. Plaintext secrets are shown only once and never stored in browser storage.

### 3.5 Publishing from the Studio

Typical flow:

1. Create content as `draft`, `approved=false`.
2. Attach approved media (public-ready where public).
3. Review facts, dates, confidentiality, consent, canonical URL, `noindex`, taxonomy.
4. Set `approved=true`.
5. Set `status=published` and `publish_at` to now/past (or future for scheduling).
6. Verify the public route.

See `docs/publishing-workflow.md` for domain-specific checklists.

---

## 4. Environment wiring

Environment variables are described by **name only** here. Never commit real values.

Backend (`backend/.env`, gitignored):

- `SECRET_KEY`, `DATABASE_URL`, `DEBUG`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`
- `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`
- `CLOUDINARY_*`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`
- `NEWSLETTER_*`, `ANALYTICS_*`, security/HSTS settings

Frontend (`frontend/.env.local`, gitignored):

- `BACKEND_URL` — server-only Django origin, e.g. `http://127.0.0.1:8000`
- `NEXT_PUBLIC_SITE_URL` — browser-visible canonical origin, e.g. `http://localhost:3000`
- `INTERNAL_AUTH_SECRET` — must exactly match the backend value; never `NEXT_PUBLIC_`
- `SITE_PROFILE_SLUG`, `CLOUDINARY_CLOUD_NAME`, optional newsletter/preview values

Rules enforced by code:

- `JWT_SIGNING_KEY` and `INTERNAL_AUTH_SECRET` must be at least 32 characters and distinct; `JWT_SIGNING_KEY` must differ from `SECRET_KEY`.
- The BFF fails closed without `INTERNAL_AUTH_SECRET`.
- Django fails closed without `JWT_SIGNING_KEY`.
- Server-only names are rejected if duplicated with a `NEXT_PUBLIC_` prefix.
- Production Next.js requires HTTPS outside loopback.

### Database selection

`config/settings.py` chooses the database from `DATABASE_URL`:

- If `DATABASE_URL` is set → **PostgreSQL** (hosted hosts require SSL; pooler-compatible options are applied).
- If `DATABASE_URL` is unset and `DEBUG=False` → startup error.
- If `DATABASE_URL` is unset and `DEBUG=True` → a **dummy** backend, not SQLite.

Isolated tests use `config.test_settings` (in-memory/temporary SQLite) or `config.postgres_test_settings` (loopback disposable PostgreSQL). `backend/db.sqlite3` is not the app database and must be preserved, not migrated.

---

## 5. Running locally

Two processes:

```bash
# Terminal 1 — backend
cd backend
python manage.py migrate        # only on the confirmed dev target
python manage.py runserver 127.0.0.1:8000

# Terminal 2 — frontend
cd frontend
npm run dev
```

Then open `http://localhost:3000`.

The frontend `BACKEND_URL` must point at the Django process. If you run Django on a different port, update `frontend/.env.local` and restart Next.js.

---

## 6. Common failure modes and what they mean

| Symptom | Likely cause | Where to look |
| --- | --- | --- |
| Public page shows "Published information is not available right now" | Django returned 404/error, or no approved/published content | Publication gate; `docs/data-classification.md` |
| `GET /api/v1/public/homepage` returns 404 | No public `SiteProfile`, or no public `SiteSettings` for it | `backend/core/home_views.py`; publish profile + settings |
| `POST /api/admin/login` returns 503 with no backend log | Next BFF could not call Django: missing/mismatched `INTERNAL_AUTH_SECRET`, wrong `BACKEND_URL`, backend down | `frontend/lib/admin-auth.ts`; frontend env vs backend env |
| `POST /api/admin/login` returns 401 | Django rejected credentials or the user is not an active superuser | Django auth logs; user/superuser state |
| Repeated `GET /health` 404 | External probe (container/platform/tool) hitting an undefined path | Use `/api/v1/health/live` and `/api/v1/health/ready` |
| DNS/host resolution error for Supabase | Network/DNS/VPN issue from the running shell, or wrong `DATABASE_URL` | Connectivity; `getent hosts <host>`; approved target |
| Next.js "uncached data during prerendering" error | Request-time fetch outside an opted-out/streamed route | Public pages use `export const instant = false` by design |

---

## 7. Where things live (quick map)

```text
backend/
  config/            settings, URL root, WSGI, test settings
  core/
    models.py        content, publication gates, media, newsletter, analytics
    urls.py          /api/v1/public/* and /api/v1/admin/* route table
    *_views.py       public and admin API views
    content_services.py  transactional content mutations + audit
    middleware.py    request IDs and error bodies
    errors.py        DRF exception formatting
    management/commands/  retention, cleanup, newsletter workers, import

frontend/
  app/(public)/      public pages
  app/(admin)/       admin Studio pages
  app/api/           BFF route handlers and discovery routes
  lib/public-*.ts    server-side public data fetchers
  lib/admin-auth.ts  BFF auth helper (internal secret, cookies, CSRF)
  lib/studio-*.ts    BFF admin/studio proxy helpers
  components/public/ public UI
  components/admin/  Studio UI
  scripts/           isolated capture/verification harnesses
```

---

## 8. What is intentionally not done here

- No deployment, DNS/TLS change, live provider call, credential rotation, production migration, or production-data change.
- No claim of WCAG/CWV certification, search ranking, or inbox delivery.
- Known gaps remain: durable cache invalidation/shared caching, Phase 25 import approval, some gallery/professional Studio gaps, npm advisories, and live staging/production verification. See `report/50-phase-32-final-acceptance-and-handover.md`.
