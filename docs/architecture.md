# Architecture and operations direction

Status: living handover summary. Phase 00 established the baseline; later phases implemented the content domain, Studio, public APIs, BFF, media, newsletter/contact flows, search/SEO/discovery, analytics/privacy controls, security hardening and deployment preparation. For authoritative current details use `docs/api.md`, `docs/environment.md`, `docs/operations.md`, `docs/data-classification.md`, `docs/publishing-workflow.md`, `docs/security-recovery.md`, `docs/backup-restore.md`, `docs/deployment-staging.md` and `docs/production-launch.md`. This document is not evidence of live production readiness.

## Current system

```text
Browser ── same origin ──> Next.js App Router UI/BFF ── server-to-server ──> Django / DRF
    │                         │                                                ├── PostgreSQL (DATABASE_URL)
    │                         ├── public pages, sitemap/feed/robots/llms       ├── Cloudinary (media)
    │                         ├── /api/admin/*, /api/studio/* allowlists       ├── Resend (contact/newsletter, owner-gated)
    │                         └── health/search/analytics/contact/newsletter    └── local/isolated test DBs for verification
    └── public HTML, admin Studio, private previews
```

Next.js 16 App Router and Django 6 are separate projects. Django remains authoritative for models, publication gates, permissions, sanitization, audit and data classification. The Next.js BFF is same-origin and allowlisted; it never replaces backend authorization. `backend/db.sqlite3` exists and must be preserved; it is not a migration source or production database. Live provider connectivity, production deployment, production migration and live indexing remain owner-gated.

## Target direction

```text
Browser ── same origin ──> Next.js UI / BFF ── server-to-server ──> Django / DRF
                                                                    ├── PostgreSQL
                                                                    ├── Cloudinary (media)
                                                                    └── Resend (email)
```

These integrations are planned, not operational. Django enforces authorization independently of the BFF. The installed Next.js BFF guide notes route handlers are public endpoints, require authorization, and should not reveal sensitive errors. Server-only credentials must never be prefixed `NEXT_PUBLIC_`.

## Route inventory

The authoritative runtime inventory is the Next.js `app/` tree and Django `core/urls.py`. As of Phase 32, the repository includes:

| Area | Status | Examples/purpose |
| --- | --- | --- |
| Public pages | Implemented | `/`, identity/career/portfolio/writing/article/gallery/professional/influences/services/contact/newsletter/search/privacy/knowledge and detail routes. |
| Public discovery | Implemented | `/robots.txt`, `/sitemap.xml`, `/sitemaps/*`, `/feed.xml`, `/feed.json`, `/llms.txt`, `/llms-full.txt`. |
| Admin Studio | Implemented | `/admin` sign-in plus studio routes for dashboard/profiles/identity/career/portfolio/writing/gallery/professional/editorial/newsletter/inbox/analytics/privacy/security/design-system/preview. |
| Next BFF routes | Implemented, allowlisted | `/api/admin/*`, `/api/studio/*`, `/api/health/*`, `/api/contact`, `/api/newsletter/*`, `/api/search`, `/api/analytics`, `/api/site-settings/*`, `/api/media/*`, `/api/resume/*`. |
| Django API | Implemented | `/api/v1/health/*`, `/api/v1/schema`, public read APIs, internal-auth admin APIs, contact/newsletter/analytics/publication endpoints. |

Not all routes are production-ready: live provider checks, staging deploy, production migration, indexing submission and owner content approval remain gated.

## Data classification

| Classification | Examples | Handling direction |
| --- | --- | --- |
| Public | Published personal-brand content, approved public media | Serve only explicitly published records; avoid caching private responses. |
| Private/personal | Contact submissions, account identifiers, unpublished drafts | Backend authorization, least-privilege access, retention policy and backups to be defined. |
| Restricted | Password hashes, session data, credentials, API keys, database URLs | Server only; never log or expose to clients; use protected environment/secret storage. |
| Unknown | Existing SQLite data | Preserve unchanged; contents, ownership and migration decision not established. |

No claim is made that any of the proposed content models exist.

## ADR 001 — PostgreSQL

**Proposed:** PostgreSQL is the primary application datastore, configured with the existing `DATABASE_URL`. Use a compatible PostgreSQL driver and URL parser, hosted TLS, pooler-appropriate connection lifetime, and a separate disposable test database. Do not apply migrations to an unconfirmed target or transfer SQLite contents automatically. Backups, retention and production configuration remain open.

## ADR 002 — Django REST Framework

**Proposed:** DRF provides the backend API, serialization and backend-enforced permissions. Keep Django's own security controls and test authentication and object-level permissions. DRF and a PostgreSQL driver are not installed; compatible versions must be verified against Django 6.1.3 and Python 3.14 before adding dependencies. Do not upgrade blindly.

## ADR 003 — Same-origin BFF

**Implemented (with ongoing hardening):** Browser requests use the Next.js origin; Next route handlers communicate with Django using a server-only `BACKEND_URL` and the internal BFF boundary. Route handlers remain publicly reachable network endpoints and never replace Django authorization. Forwarding, Origin/CSRF checks, bounded payloads, allowlists, timeouts, error handling, privacy headers and revalidation are implemented where applicable; edge/WAF and deployment topology remain owner responsibilities.

## ADR 004 — Authentication

**Proposed:** Prefer Django-backed sessions using secure HttpOnly cookies, CSRF protection and server-side permission checks, subject to deployment topology validation. Administrative operations require superuser authorization on the backend; do not rely solely on hidden frontend UI. Cookie domain, session forwarding, login flow, rate limiting, and recovery remain to be designed and tested. No authentication flow is implemented beyond Django's built-in admin.

## ADR 005 — Deployment

**Proposed:** Deploy Next.js and Django as separate services behind a same-origin edge routing arrangement, use managed PostgreSQL and server-side secret injection, and terminate TLS. Provider, topology, static/media strategy, CI, monitoring, backup, and rollback remain undecided. No deployment configuration exists. `DEBUG=True` and empty `ALLOWED_HOSTS` are development defaults, not production configuration.

## Local baseline commands

Backend: `python -m pip install -r requirements.txt`, `python manage.py check`, `python manage.py test`, `python manage.py makemigrations --check --dry-run`, `python manage.py runserver` (default port 8000). The existing database configuration is incomplete; database operations require a safe configured database.

Frontend: `npm ci`, `npm run dev` (default port 3000), `npm run lint`, `npm run typecheck`, `npm run build`, `npm run start`. `npm ci` replaces `node_modules`; run it only where replacing that local dependency tree is appropriate. No frontend test script exists.

## Implementation sequence

Implemented through Phases 01–31 for local preparation and automated coverage; Phase 32 records final acceptance status and handover. Remaining production work is owner-gated: staging deploy/smoke, production migration/backup/restore rehearsal, live provider verification, canonical/SEO/crawler live checks, indexing requests and closure of inherited gates listed in reports 15, 16, 24B, 25, 27, 28, 29, 30 and 31.
