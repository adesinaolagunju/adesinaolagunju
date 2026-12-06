# 69 — Next.js + Django Architecture Audit

## Status
**COMPLETED — audit only, no files modified**

## Scope
Architectural assessment of the Adesina Olagunju application covering:
- `frontend/app/api/**/route.ts` Route Handlers
- Next.js server/client data flow to Django
- Auth/session/cookie/authorization boundaries
- Duplication of business logic/data operations
- BFF fit, security, complexity, and performance
- Recommendations keeping Django as single source of truth

## Evidence reviewed (read-only)
- Policy/guidance: `DEVELOPMENT_POLICY.md`, `AGENTS.md`, `frontend/AGENTS.md` (no `backend/AGENTS.md` found).
- Frontend API routes: all 22 files under `frontend/app/api/**/route.ts`.
- Frontend BFF/shared libs: `frontend/lib/admin-auth.ts`, `studio-proxy.ts`, `studio-allowlist.ts`, `studio-writing-actions.ts`, `studio-client.ts`, `media-proxy.ts`, `public-revalidation.ts`, `upstream-timeout.ts`, `api.ts`, `analytics.ts`, `content.ts`, `career.ts`, `portfolio.ts`, `writing.ts`, `profile-preview.ts`, `public-*.ts`, `seo.ts`, `discovery.ts`, `llms.ts`, `newsletter.ts`.
- Frontend config/app: `frontend/next.config.ts`, `frontend/app/layout.tsx`, `frontend/app/(admin)/admin/page.tsx`, `frontend/components/admin/studio-shell.tsx`, `frontend/app/(admin)/admin/preview/[id]/page.tsx`.
- Backend entry/config: `backend/config/settings.py`, `backend/config/urls.py`, `backend/core/urls.py`, `backend/core/middleware.py`, `backend/core/errors.py`, `backend/core/permissions.py`, `backend/core/authentication.py`, `backend/core/auth_views.py`, `backend/core/views.py`.
- Backend domain/views/services sampled: `analytics_views.py`, `analytics.py`, `contact_views.py`, `newsletter_views.py`, `newsletter_config.py`, `newsletter_outbox.py`, `search_views.py`, `home_views.py`, `knowledge_views.py`, `seo_views.py`, `content_views.py`, `content_services.py`, `media_views.py`, `media_services.py`, `article_views.py`, `article_services.py`, `rich_text.py`, `portfolio_services.py`, `models.py` (selected sections), `validation.py`.
- Runtime/structure checks: `find frontend/app/api -type f`, `find frontend/lib -type f`, grep for frontend fetches/DB packages/storage APIs, route counts, backend view/serializer counts.

## High-level architecture

| Layer | Role | Source of truth |
|---|---|---|
| Next.js App Router (`frontend/app`) | Public rendering, admin UI, Route Handlers/BFF adapters, cache revalidation triggers, security headers/CSP | No persistent business database |
| Django + DRF (`backend/core`, `backend/config`) | Domain models, validation, publication rules, auth, permissions, media/catalog/newsletter/contact/analytics/search/business workflows, persistence | **Primary system of record** (PostgreSQL via `DATABASE_URL`) |
| External services | Cloudinary media storage, Resend email provider, PostgreSQL | Data/media delivery; Django owns metadata/state |

**Assessment:** The intended shape is mostly correct: Django is the authoritative backend and Next.js acts as frontend/BFF. The main architectural risk is not a second database, but boundary drift: some frontend logic duplicates/approximates backend rules, and public reads are uncached `no-store` requests.

## 1) Next.js API Route Handler inventory

Total: **22 route handlers**.

| Route | Methods | Classification | Upstream Django target(s) | BFF responsibilities | Notes |
|---|---:|---|---|---|---|
| `frontend/app/api/admin/[action]/route.ts` | GET, POST | **Auth adapter / BFF logic** | `/api/v1/admin/auth/csrf` equivalent not used; proxies login/refresh/logout/me/revoke-all/security/session-revoke/2FA endpoints via `authRequest` | Issues/verifies `admin_csrf` cookie, validates origin+CSRF for mutating actions, bounds login body, maps auth payloads, sets/clears `admin_access`/`admin_refresh` HttpOnly cookies | Not a simple proxy; it owns browser-session cookie adaptation. |
| `frontend/app/api/admin/security/route.ts` | POST | **BFF proxy + input shaping** | `/api/v1/admin/auth/two-factor/*` via `authRequest` | Origin/CSRF via `validMutation`, strict payload allowlist/regex validation, action-to-endpoint mapping | Good narrow command endpoint. |
| `frontend/app/api/analytics/route.ts` | POST | **BFF validation adapter** | `/api/v1/public/analytics/event` | Same-origin check, content-type check, 4KB body cap, event/path allowlist, forwards internal secret and UA; returns 204 on failure | Independent validation/gating logic; backend still records aggregates. |
| `frontend/app/api/contact/route.ts` | POST | **BFF proxy + validation** | `/api/v1/public/contact` | Origin/content-type check, 8KB bound, timeout, status normalization, no-store | No business persistence in Next. |
| `frontend/app/api/health/[check]/route.ts` | GET | **Proxy (via lib)** | `/api/v1/health/live` or `/ready` via `frontend/lib/api.ts` | Path allowlist (`live`/`ready`), no-store, error normalization | Thin health adapter. |
| `frontend/app/api/media/route.ts` | GET, POST | **BFF proxy + validation** | `/api/v1/admin/media` | GET query sanitization/pagination bounds; POST CSRF/origin, multipart pass-through body bound, auth/internal secret forwarding via `mediaProxy` | Media bytes flow through Next to Django/Cloudinary path. |
| `frontend/app/api/media/[id]/route.ts` | PATCH, DELETE | **BFF proxy + validation** | `/api/v1/admin/media/{id}` | ID regex, CSRF/origin, JSON content-type/8KB bound, conflict/error mapping | No media state owned by Next. |
| `frontend/app/api/newsletter/[action]/route.ts` | POST | **BFF proxy + security adapter** | `/api/v1/public/newsletter/{action}` | Action allowlist, origin/content-type check, 2KB bound, derives HMAC client id from `x-forwarded-for`+`INTERNAL_AUTH_SECRET`, sends internal auth/client headers | Important anti-abuse adapter; depends on trusted proxy behavior. |
| `frontend/app/api/resume/[slug]/route.ts` | GET | **Proxy/stream adapter** | `/api/v1/public/resume/{slug}/pdf` | Slug regex, timeout, content-type check, private no-store PDF response | Uses `publicBackendUrl`; simple. |
| `frontend/app/api/search/route.ts` | GET | **Proxy (via lib)** | `/api/v1/public/search` via `frontend/lib/public-search.ts` | Query length cap, no-store/noindex, 503 normalization | Read-only. |
| `frontend/app/api/site-settings/[slug]/route.ts` | GET | **Proxy** | `/api/v1/public/site-settings/{slug}` | Slug regex, timeout, no-store, 404/503 mapping | Read-only. |
| `frontend/app/api/studio/career/import/route.ts` | POST | **BFF proxy** | `/api/v1/admin/career/credentials/import` | CSRF/origin, JSON content-type, 64KB bound, allowlisted fixed path | Narrow privileged endpoint. |
| `frontend/app/api/studio/newsletter-export/route.ts` | GET | **BFF proxy + response shaping** | `/api/v1/admin/newsletter/subscribers/export` | Query allowlist/slicing, auth forwarding, CSV content-disposition/no-store/noindex headers | Streams CSV; no data transformation beyond headers. |
| `frontend/app/api/studio/portfolio/projects/[id]/preview/route.ts` | GET | **BFF proxy** | `/api/v1/admin/portfolio/projects/{id}/preview` | Numeric ID allowlist, auth forwarding | Read-only studio preview. |
| `frontend/app/api/studio/[resource]/route.ts` | GET, POST | **Generic BFF proxy/gateway** | Allowlisted collection paths under `/api/v1/admin/...` | Resource allowlist, per-resource query allowlist/sanitization, CSRF for POST, JSON content-type, 64KB bound, collection write allowlist | Central gateway; good control point, but high responsibility. |
| `frontend/app/api/studio/[resource]/[id]/route.ts` | GET, PATCH, DELETE, POST | **Generic BFF proxy/gateway + action mapping** | Allowlisted detail paths and selected action endpoints | Resource/ID allowlist, special view/action mappings, CSRF for mutating methods, JSON/content-type/64KB bounds, timeout override for contact retry | Most complex route; careful allowlist maintenance required. |
| `frontend/app/api/studio/writing/articles/[id]/autosave/route.ts` | POST | **BFF proxy** | `/api/v1/admin/writing/articles/{id}/autosave` | Via `writingAction`: ID check, CSRF, JSON, 64KB bound | Thin wrapper. |
| `frontend/app/api/studio/writing/articles/[id]/draft/route.ts` | POST | **BFF proxy** | `/api/v1/admin/writing/articles/{id}/draft` | Same as above | Thin wrapper. |
| `frontend/app/api/studio/writing/articles/[id]/preview/route.ts` | GET, POST | **BFF proxy** | `/api/v1/admin/writing/articles/{id}/preview` | GET proxies read; POST applies mutation guards/body bound | Preview rendering authority remains backend. |
| `frontend/app/api/studio/writing/articles/[id]/publish/route.ts` | POST | **BFF proxy** | `/api/v1/admin/writing/articles/{id}/publish` | Mutation guards/body bound | Publish rule enforcement is backend. |
| `frontend/app/api/studio/writing/articles/[id]/restore/route.ts` | POST | **BFF proxy** | `/api/v1/admin/writing/articles/{id}/restore` | Mutation guards/body bound | Revision/restore logic is backend. |
| `frontend/app/api/studio/writing/articles/[id]/revisions/route.ts` | GET | **BFF proxy** | `/api/v1/admin/writing/articles/{id}/revisions` | ID allowlist, auth forwarding | Read-only. |

## 2) Proxy-only vs independent business logic

### Mostly proxy/BFF adapters (no domain persistence)
Almost all routes proxy to Django. The routes with **meaningful Next-side logic** are:

| Area | Next-side logic | Business logic? | Assessment |
|---|---|---|---|
| `api/admin/[action]`, `lib/admin-auth.ts` | CSRF cookie issuance, origin+timing-safe CSRF validation, access/refresh cookie lifecycle, auth endpoint mapping | **Auth/session adapter logic**, not domain business rules | Appropriate BFF responsibility; keep thin. |
| `api/admin/security` | Strict payload shape/action mapping before proxy | Input-shaping only | Good. |
| `api/analytics` | Event allowlist, path allowlist/normalization constraints, same-origin, secret-forwarded ingest | **Validation/gating logic**; event recording is backend aggregate logic | Acceptable edge filter; backend remains authority. |
| `api/newsletter/[action]` | Client identifier HMAC derivation from edge IP + internal secret | **Anti-abuse adapter logic** | Appropriate, but trust boundary must be documented. |
| `api/studio/[resource]*`, `studio-allowlist.ts`, `studio-writing-actions.ts` | Path allowlists, query param allowlists, body size/content-type checks, action mapping | Access-control/routing logic | Good BFF gateway pattern. |
| `api/media/*`, `media-proxy.ts` | Multipart/JSON bounds, query sanitization, auth forwarding | Adapter logic | Good. |
| `lib/public-revalidation.ts` | Revalidates fixed paths/tags after successful studio mutations | Cache-control logic | Frontend-specific; should be best-effort only. |
| `lib/writing.ts` | Tiptap sanitization, plain-text extraction, YouTube ID parsing, URL checks | **Content-shaping logic duplicated with backend** | Defense-in-depth useful, but drift risk. |
| `lib/profile-preview.ts` | Normalizes preview payload for rendering | Presentation shaping | Acceptable if backend payload remains authoritative. |
| `lib/seo.ts`, `lib/llms.ts`, `lib/discovery.ts`, sitemap/feed routes | Compose public metadata/documents from Django discovery/data | Presentation/composition logic | Appropriate frontend concern. |

### Independent backend-equivalent business logic?
- **No Next.js database/business datastore** was found (`rg` found no Prisma/Drizzle/SQLite/Postgres client usage in frontend).
- **No direct model mutations** occur in Next.js. Mutations are proxied to Django.
- The main duplication risk is **validation/sanitization/composition logic**, especially rich-text sanitization and URL/media rules.

## 3) Duplication between Next.js and Django

| Area | Next.js | Django | Risk | Recommendation |
|---|---|---|---|---|
| Rich text/Tiptap sanitization | `frontend/lib/writing.ts` (`sanitizeDocument`, `youtubeIdFromUrl`, URL/attr bounds) | `backend/core/rich_text.py`, `article_services.py`, `article_views.py` | **High drift risk**; frontend may accept/reject differently than backend | Keep backend as canonical validator/renderer. Treat frontend sanitizer as UX preflight only; add shared fixture tests for allowlist parity. |
| URL/media validation | `safeExternalUrl`/`safeMediaUrl` in `frontend/lib/career.ts`, portfolio/public libs, admin-auth origin checks | `validate_http_url`, media/public serializers/services | Medium drift risk | Centralize frontend URL policy helpers; document that backend rejects unsafe values regardless. |
| Newsletter availability/config | `frontend/lib/newsletter.ts` checks env flags and calls `/public/newsletter/status` | `backend/core/newsletter_config.py`, `newsletter_views.py` | Low/medium; env mismatch can confuse UI | Prefer backend status as authoritative; frontend env checks only for fast hide. |
| Analytics event/path gating | `frontend/app/api/analytics/route.ts` allowlist mirrors backend patterns | `backend/core/analytics.py`, `analytics_views.py` | Medium drift risk | Share a single allowlist source/generated artifact or test parity. |
| Public identity/profile preview shaping | `frontend/lib/profile-preview.ts`, public libs normalize payloads | Django serializers/public views | Low; presentation only | Keep normalization defensive and readonly. |
| Revalidation scope | `frontend/lib/public-revalidation.ts` fixed path/tag list | Django publication state | Medium stale-cache/over-invalidation risk | Drive revalidation from backend-owned resource tags/contracts; add tests. |

**Conclusion:** Django remains the data/business source of truth. Duplication is mostly defensive validation and presentation composition; the key maintenance burden is keeping these rules aligned.

## 4) Authentication, cookies, sessions, and authorization

### Admin auth flow (BFF-mediated)
1. **Login UI** (`frontend/app/(admin)/admin/page.tsx`) fetches `/api/admin/csrf`, then POSTs `/api/admin/login` with `X-CSRF-Token`.
2. **Next BFF** (`api/admin/[action]`) validates origin + CSRF cookie/header (`lib/admin-auth.ts`), bounds login JSON body, and proxies to Django `/api/v1/admin/auth/login`.
3. **Django** (`core/auth_views.py`, `authentication.py`) authenticates superuser credentials, applies throttling, optional TOTP/recovery code, creates `AdminSession`, issues short access JWT and refresh JWT bound to session/JTI.
4. **Next BFF** sets HttpOnly cookies: `admin_access` and `admin_refresh` (`SameSite=Lax`, `HttpOnly`, `Secure` in production, `Path=/`). It does **not** expose tokens to client JS.
5. **Studio client** (`lib/studio-client.ts`) calls BFF routes (`/api/studio/*`, `/api/admin/*`) with `X-CSRF-Token` for mutations. On 401, it attempts one refresh via `/api/admin/refresh`.
6. **Privileged BFF routes** forward `Authorization: Bearer <admin_access>` and `X-Internal-Auth` to Django. Django enforces `InternalOnly + IsSuperuser + AdminJWTAuthentication`.

### Cookies/sessions
| Cookie | Set by | Purpose | Security attributes observed |
|---|---|---|---|
| `admin_csrf` | Next `api/admin/[action]` GET csrf | Double-submit CSRF token for BFF mutations | `HttpOnly`, `SameSite=Lax`, `Secure` in prod, `Path=/`, short max-age on issue |
| `admin_access` | Next BFF auth endpoints | Admin access JWT for BFF->Django calls | `HttpOnly`, `SameSite=Lax`, `Secure` in prod, `Path=/` |
| `admin_refresh` | Next BFF auth endpoints | Refresh JWT | `HttpOnly`, `SameSite=Lax`, `Secure` in prod, `Path=/` |

- Django also has standard session/CSRF settings enabled in `settings.py`, but the admin Studio flow inspected uses JWT cookies managed by Next BFF, not Django browser session auth.
- `AdminSession` rows are server-side revocable state; refresh rotates JTI and checks session active/expiry.

### Authorization
- **Django**: default DRF permission is authenticated; admin endpoints use `ProtectedView`/`IsSuperuser` and internal auth checks. Public endpoints explicitly use `AllowAny`.
- **Next BFF**: enforces origin + CSRF for mutating admin/studio/media actions; relies on presence of access cookie before proxying many requests. It should be treated as defense-in-depth, not final authorization.
- **Route allowlists**: `studio-allowlist.ts` is a strong control preventing arbitrary path proxying.

### Gaps/risks
- **CSRF token transport**: CSRF cookie is HttpOnly and token is also returned in JSON from `/api/admin/csrf`; client sends header value. This is acceptable for double-submit if origin checks hold, but ensure CSRF endpoint is same-origin only and aggressively no-store (it is no-store). 
- **No explicit rate limiting on some public Next routes** (`/api/search`, `/api/site-settings`, `/api/resume`) beyond backend/infra behavior; Django search has no DRF throttle class shown.
- **`x-forwarded-for` trust**: newsletter BFF derives client id from first forwarded IP. Correct only behind trusted proxy that overwrites header.
- **Preview route** (`frontend/app/(admin)/admin/preview/[id]/page.tsx`) fetches Django directly with bearer token from cookie in Server Component. This is fine if server-only and no-store/private; ensure it never leaks through caching.

## 5) Server Components: direct Django or through Next.js API routes?

### Direct Django access (server-side)
Most public data loaders in `frontend/lib/public-*.ts`, plus `seo.ts`, `discovery.ts`, `llms.ts`, and `api.ts`, fetch Django directly using `publicBackendUrl`/`BACKEND_URL`, `cache: "no-store"`, `redirect: "error"`, timeout, and often `await connection()`.

Evidence:
- Public libs: `public-home.ts`, `public-site.ts`, `public-identity.ts`, `public-career.ts`, `public-portfolio.ts`, `public-writing.ts`, `public-articles.ts`, `public-gallery.ts`, `public-professional.ts`, `public-editorial.ts`, `public-search.ts`, `public-privacy.ts`, `seo.ts`, `discovery.ts`.
- Admin server preview page: `app/(admin)/admin/preview/[id]/page.tsx` fetches Django admin preview endpoint directly with access cookie.
- No `fetch("/api/...")` found in server/public app code except admin login client page.

### Through Next.js API routes (client/browser -> BFF -> Django)
Admin/studio client UI uses Next routes:
- `studio-client.ts` uses `/api/admin/csrf`, `/api/admin/refresh`, and `/api/studio/...` or other BFF paths.
- Admin login page posts to `/api/admin/login`.
- Studio shell verifies session via `/api/admin/me`.

### Assessment
This is a **reasonable split**:
- Server Components can safely call Django directly on the server.
- Browser/admin interactions go through Next BFF routes so secrets, internal auth, token cookies, CSRF, and allowlists stay server-side.
- Risk: two HTTP styles to maintain (direct server lib fetches and BFF proxies). They should share timeout/header/error conventions.

## 6) BFF practice assessment

### What is good
- **Clear BFF boundary for privileged browser actions**: `/api/admin`, `/api/studio`, `/api/media` keep access tokens/internal secret off the client.
- **Allowlist-based proxying**: `studio-allowlist.ts` avoids arbitrary upstream path forwarding.
- **Defense-in-depth checks**: origin checks, CSRF double-submit, body size bounds, content-type checks, regex ID/slug validation, `redirect: "error"`, timeouts.
- **No Next.js persistent business DB**: Django/Postgres remains system of record.
- **Security headers**: strong CSP/default headers in `next.config.ts`; private/noindex/no-store on admin/API surfaces.
- **Backend authority**: Django enforces validation, permissions, publication state, audit, rate limits on sensitive endpoints.

### Where it deviates / needs care
- **Public reads mostly bypass BFF** and hit Django directly from server libs. That’s fine for RSC, but means BFF is not a single ingress for all backend calls.
- **`cacheComponents: true` with pervasive `cache: "no-store"` and `connection()`** effectively opts many public pages out of static caching. This simplifies freshness but can become a performance bottleneck.
- **Revalidation contract is broad and possibly incomplete**: `revalidatePublicAfterWrite` invalidates fixed paths and tags, but public fetches generally do not attach `next.tags`. Path invalidation may work; tag invalidation may be partially ineffective. Verify in Next 16 behavior.
- **Some routes have bespoke logic** (`admin/[action]`, `newsletter/[action]`, `analytics`) instead of shared BFF utilities. Acceptable now, but add shared conventions for auditing/logging/status mapping.
- **Inconsistent upstream base URL use**: `publicBackendUrl` vs `BACKEND_URL`. Mostly intentional (public read replica/local override vs admin/internal), but should be explicitly documented to avoid accidental sensitive traffic routing.

## 7) Security, complexity, and performance findings

### Security strengths
- Django default auth is restrictive; admin views use superuser/internal checks.
- JWTs are bound to server-side `AdminSession`, refresh rotation, revocation, audit logging.
- Next BFF keeps tokens in HttpOnly cookies; mutating routes require origin + CSRF.
- Studio resource allowlist prevents client-controlled upstream paths.
- Request bodies are size-bounded in BFF routes.
- Django rich text is server-rendered/sanitized; stored HTML is regenerated.
- CSP, noindex, no-store, frame denial, nosniff, referrer policies configured in Next.
- Media upload normalization/size/pixel checks and Cloudinary delivery constraints in backend.

### Security concerns / hardening opportunities
| Severity | Finding | Evidence | Recommendation |
|---|---|---|---|
| Medium | **Newsletter client-id trusts `x-forwarded-for` first IP** | `frontend/app/api/newsletter/[action]/route.ts` | Only trust this behind a proxy that overwrites XFF; consider using platform-provided trusted client IP header or verifying proxy chain. Document deployment requirement. |
| Medium | **Public Next routes lack explicit edge/app rate limiting** | `api/search`, `api/site-settings`, `api/resume`, `api/health` have no throttle; Django search view has no throttle class | Add lightweight rate limiting/WAF rules at edge for public GET/POST endpoints, especially search/contact/newsletter. |
| Medium | **Dual sanitization/parsing logic can drift** | `frontend/lib/writing.ts` vs `backend/core/rich_text.py` | Add parity tests/fixtures; make backend rejection messages canonical and frontend advisory. |
| Low | **Auth refresh endpoint behavior depends on cookie presence and proxy conventions** | `api/admin/[action]` refresh returns 401 when no refresh cookie | Ensure consistent 401/503 semantics and audit logging for abuse patterns. |
| Low | **Error normalization can hide useful ops detail** | many BFF routes map upstream failures to generic 503/401 | Keep generic to clients, but log structured server-side diagnostics with request IDs, never secrets. |
| Low | **Preview endpoint renders admin data server-side** | `admin/preview/[id]/page.tsx` uses access cookie and backend preview | Ensure `cache: no-store`, private headers, no static generation; current code uses cookies/no-store patterns. |

### Complexity concerns
- `frontend/app/api/studio/[resource]/[id]/route.ts` is a multi-resource action router; easy to miss an allowlist/capability case. Keep it table-driven and tested.
- `frontend/lib/public-revalidation.ts` contains broad hardcoded path/tag lists; maintenance burden as routes evolve.
- Many `public-*.ts` files repeat fetch/validation patterns; good for isolation, but shared helper could reduce inconsistency.

### Performance/bottleneck concerns
| Area | Observation | Impact | Recommendation |
|---|---|---|---|
| Public data fetching | Most public server libs use `await connection()` and `fetch(..., {cache:'no-store'})` | Every request hits Django; higher latency/cost | Introduce explicit caching strategy: `revalidate`, tags, or Cache Components-compatible patterns for safe public content. |
| Cache invalidation | `revalidatePublicAfterWrite` invalidates many paths/tags after any publication-path mutation | Over-invalidation or ineffective tag invalidation | Map resource writes to precise tags/paths; ensure fetches use same tags. |
| Search | Django search builds ranked results and slices in Python for non-Postgres path; Postgres path uses SearchVector/SearchRank but no throttle | Potential heavy queries under abuse | Add DB indexes already present? migration mentioned; add query limits/throttle/caching for common queries. |
| Analytics ingest | Frontend forwards event to Django with 3s timeout; returns 204 on failure | Good UX, possible silent loss | Acceptable by design; monitor drop rate server-side. |
| Media proxy | Uploads/patches pass through Next route to Django | Extra hop and memory/body buffering | Keep bounds strict; consider direct-to-storage signed upload only if architecture changes later. |
| Admin studio bundle/client behavior | Many client components fetch through BFF; shell verifies session on mount | Normal; watch waterfalling | Use server-side gating where possible; keep client fetches parallel. |

## 8) Recommended target architecture (Django source of truth)

### Principles
1. **Django owns domain truth**: models, validation, authorization, publication state, workflows, audit, side effects.
2. **Next.js owns delivery**: rendering, routing, UX composition, caching/revalidation, browser session adapter, edge protections.
3. **BFF is thin and explicit**: no business decisions that can diverge from Django.
4. **Every privileged browser mutation goes through BFF allowlists**; no arbitrary proxying.
5. **Public reads are server-side, cacheable, and tag-driven** where safe.

### Recommended boundaries

```text
Browser (public)
  -> Next.js Server Components / Route Handlers (composition, caching, SEO)
    -> Django public read APIs (authoritative, published-only)
      -> PostgreSQL / Cloudinary metadata

Browser (admin)
  -> Next.js BFF /api/admin/* /api/studio/* /api/media/*
    -> validates origin+CSRF+shape+allowlist
    -> forwards internal auth + bearer token
      -> Django admin APIs (authoritative authZ/business rules)
        -> PostgreSQL / Cloudinary / Resend
```

### Concrete recommendations

#### A. Keep/fix BFF boundaries
- Keep `studio-allowlist.ts` as mandatory control; add tests for every new studio resource/action.
- Consolidate common BFF concerns into shared helpers: origin/CSRF check, JSON body bound, upstream fetch wrapper, error mapping, audit-safe logging.
- Keep tokens out of client JS; continue HttpOnly cookie pattern.
- Document `PUBLIC_BACKEND_URL` vs `BACKEND_URL` semantics clearly in env docs and runtime checks.

#### B. Reduce duplication/drift
- Make Django the canonical validator for rich text, publication rules, URL/media rules. Frontend validation should be advisory.
- Add contract/parity tests: Tiptap node/mark allowlist fixtures run against both frontend sanitizer and backend renderer/validator.
- Generate or centrally define analytics event/path allowlists if possible; otherwise add parity tests.

#### C. Improve caching without losing correctness
- Move public read fetches from blanket `no-store` to **tagged caching** for published content (`next.tags` / equivalent Next 16 cache APIs) and precise revalidation.
- Keep truly dynamic/private responses `no-store`: admin, preview, auth, newsletter actions, contact submit, analytics ingest, health as needed.
- Replace broad `revalidatePublicAfterWrite` with resource-to-tag mapping. Example: writing mutation revalidates `public:article`, article routes, feeds/sitemap; profile mutation revalidates profile/home/seo tags.

#### D. Security hardening
- Add edge/app rate limiting for public search/contact/newsletter/resume/site-settings.
- Ensure deployment overwrites/validates forwarding headers; do not trust raw client XFF.
- Add structured server logs with request IDs for BFF upstream failures (no secrets/body dumps).
- Consider CSP/report-only tuning and periodic dependency audits.

#### E. Operational clarity
- Add an architecture diagram and BFF contract table to docs (route -> upstream -> auth -> cache -> rate limit).
- Add automated tests for BFF route allowlists, CSRF/origin enforcement, body size limits, and auth cookie lifecycle.
- Add performance budget/SLO for public page TTFB given Django-upstream dependency.

## Suggested backlog (priority order)
1. **P1**: Add parity tests for Tiptap sanitization/render allowlist (frontend vs backend).
2. **P1**: Define and test cache tags for public Django reads; narrow revalidation scope.
3. **P1**: Add rate limiting/WAF policy for public BFF endpoints and search.
4. **P2**: Refactor shared BFF fetch/guard utilities to reduce route-specific drift.
5. **P2**: Document and enforce `BACKEND_URL`/`PUBLIC_BACKEND_URL` deployment rules.
6. **P3**: Evaluate selective ISR/tag caching for public pages after tag contract is stable.

## Verification status
- **Tests run:** None (read-only audit).
- **Checks run:** File inspection, `rg/find/ls/sed` inventory commands.
- **Not verified:** Runtime behavior under production proxy headers, actual Next 16 `revalidateTag` semantics in this exact build, live cache hit rates, latency/TTFB, and end-to-end auth/session behavior.
- **Residual risk:** Audit is based on static inspection of representative files and route inventory; uninspected backend modules may contain additional edge-case logic.

## Bottom line
The application already follows the core BFF direction: **Django is the system of record and Next.js is primarily a frontend + controlled BFF adapter**. The next architectural step is not moving business logic into Next.js, but **tightening boundaries**: reduce rule duplication, make caching/tag invalidation deliberate, and harden public-route abuse protections.
