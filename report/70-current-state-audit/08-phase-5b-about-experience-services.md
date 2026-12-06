# Phase 5b: About, Experience, Initiatives, Services, Contact, navigation, résumé PDF, build guard

Date: 2026-12-06. Branch: `restructure/phase-5b-about-experience-services` (from `restructure/phase-5a-insights-work-gallery`). Not pushed, not deployed.

## Commits

| Commit | Scope |
| --- | --- |
| `4cdcca2` | Backend: initiative `stage` (0033, prints every initiative title); service deliverables, technologies, related public projects, enquiry type (0034); contact `enquiry_type` (0035) |
| `9c52964` | Backend tests: stage, service payload and privacy, cross-profile refusal, enquiry type and subject |
| `d876fff` | Frontend: `/about` (anchored sections, JSON-LD), `/experience`, `/initiatives`, `/services`, contact enquiry type; identity, career and editorial routes removed |
| `6377a8a` | Frontend: `/resume.pdf` route; 308 redirects; Person `@id` `/about#person`; sitemap, llms.txt and homepage links |
| `3f786b1` | Backend: site navigation keys (`about`, `experience`, `initiatives`, `services`, `work`, `insights`, `gallery`, `contact`) |
| `c7b0197` | Studio (minimal): initiative stage; service fields; inbox enquiry type |
| `cd1dd95` | Build guard (`prebuild`), `gen:api` and `gen:api:check`, fresh fixture per Playwright run, fixture payloads |
| `e26ebec` | Backend test: private identity sections never reach the public payload |
| `6e1497b` | CI and docs: build step skips the wait; generated types checked in CI; deployment doc |
| `ff88c1d` | E2E: redirects, /about, experience, PDF, initiatives, services, contact, navigation |
| `78b131e` | E2E isolation: fixture state restored after the about/experience spec; PDF cache regenerated |

Plus the report commit that follows this file.

## Test counts

| Suite | 5a end | 5b end |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 179 | 189 OK |
| Unit (vitest) | 48 | 55 pass (6 build-guard tests, 1 contact preselect test added) |
| E2E (Playwright, production build, fresh fixture) | 35 | 62 pass |

`manage.py check`: no issues. `makemigrations --check`: no changes. `npm run lint`: 0 warnings. `tsc --noEmit`: clean.

## Migrations (disposable PostgreSQL only)

- `0033_initiative_stage`: adds `Initiative.stage` (default `active`) and prints every initiative. Verified on a DB seeded with two initiatives at 0032:

```
[0033] initiatives given stage "active" by default: 2
[0033]   #1 'Fixture initiative one' (fixture-initiative-one): stage = active; correct it in Studio if needed
[0033]   #2 'Fixture initiative two' (fixture-initiative-two): stage = active; correct it in Studio if needed
```

- `0034_service_enquiry_fields`: service `deliverables`, `technologies`, `related_projects` (M2M to Project), `enquiry_type`.
- `0035_contact_enquiry_type`: contact `enquiry_type` (default `other`).

Migrate 0032 → 0035 → 0032 → 0035 passes; `makemigrations --check` reports no changes. None of these delete rows.

## Backend changes

- Initiative `stage` (active, experiment, future) in the public payload (`stage`) and admin API.
- Service public payload: `name`, `slug`, `summary` (the stored `contribution`), `category`, `public_url`, `enquiry_url` (only when available), `available`, `position`, `deliverables` (lines), `technologies` (lines), `related_projects` (`[{title, slug}]`, public projects of the same profile only), `enquiry_type`.
- Service admin: `related_projects` must belong to the service's profile (400 otherwise; the admin error envelope has no field detail, the test checks the row is not saved).
- Contact: `enquiry_type` is validated (choice field, default `other`), stored, shown in the admin inbox payload, and used in the notification subject: `[<label>] New enquiry from <name>`.
- Site navigation: `about` only when the profile has introduction content (bio or identity sections); `experience` when any experience, education, skill or credential is published; `initiatives` when initiatives, programmes, teaching, speaking or media exist; `services`, `work`, `insights`, `gallery` as before; `contact` always. Retired keys (`resume`, `education`, `skills`, `certifications`, `teaching`, `speaking`, `media`, `influences`, `writing`, `portfolio`, `knowledge`, `profile`) never appear. The career payload keeps `resume` as the signal for the PDF link.

## Routes

Build with the backend up (fresh build, `prebuild` guard passed on attempt 1):

```
┌ ○ / 15m 30d
├ ○ /_not-found
├ ○ /about 15m 30d
├ ○ /admin
├ ○ /admin/analytics
├ ○ /admin/dashboard
├ ○ /admin/editorial
├ ○ /admin/gallery
├ ○ /admin/inbox
├ /admin/preview/[id]
│ └ ◐ /admin/preview/[id]
├ ○ /admin/privacy
├ ○ /admin/professional
├ ○ /admin/profiles
├ /admin/profiles/[id]
│ └ ◐ /admin/profiles/[id]
├ /admin/profiles/[id]/career
│ └ ◐ /admin/profiles/[id]/career
├ /admin/profiles/[id]/identity
│ └ ◐ /admin/profiles/[id]/identity
├ /admin/profiles/[id]/portfolio
│ └ ◐ /admin/profiles/[id]/portfolio
├ /admin/profiles/[id]/social-links
│ └ ◐ /admin/profiles/[id]/social-links
├ ○ /admin/security
├ ○ /admin/writing
├ /admin/writing/[id]
│ └ ◐ /admin/writing/[id]
├ ○ /admin/writing/new
├ ƒ /api/admin/[action]
├ ƒ /api/admin/security
├ ƒ /api/analytics
├ ƒ /api/contact
├ ƒ /api/health/[check]
├ ƒ /api/media
├ ƒ /api/media/[id]
├ ƒ /api/media/[id]/visibility
├ ƒ /api/search
├ ƒ /api/site-settings/[slug]
├ ƒ /api/studio/[resource]
├ ƒ /api/studio/[resource]/[id]
├ ƒ /api/studio/career/import
├ ƒ /api/studio/portfolio/projects/[id]/preview
├ ƒ /api/studio/writing/articles/[id]/autosave
├ ƒ /api/studio/writing/articles/[id]/draft
├ ƒ /api/studio/writing/articles/[id]/preview
├ ƒ /api/studio/writing/articles/[id]/publish
├ ƒ /api/studio/writing/articles/[id]/restore
├ ƒ /api/studio/writing/articles/[id]/revisions
├ ○ /contact 15m 30d
├ ○ /experience 15m 30d
├ ○ /feed.json 15m 30d
├ ○ /feed.xml 15m 30d
├ ○ /gallery 15m 30d
├ /gallery/[slug] 15m 30d
│ ├ ◐ /gallery/[slug] 15m 30d
│ └ ○ /gallery/fixture-photograph 15m 30d
├ /gallery/albums/[slug] 15m 30d
│ ├ ◐ /gallery/albums/[slug] 15m 30d
│ └ ○ /gallery/albums/fixture-album 15m 30d
├ ○ /initiatives 15m 30d
├ ○ /insights 15m 30d
├ /insights/[slug] 15m 30d
│ ├ ◐ /insights/[slug] 15m 30d
│ └ ○ /insights/fixture-article 15m 30d
├ ○ /llms-full.txt 15m 30d
├ ○ /llms.txt 15m 30d
├ ○ /privacy 15m 30d
├ ○ /resume.pdf 15m 30d
├ ƒ /robots.txt
├ ◐ /search 15m 30d
├ ○ /services 15m 30d
├ ○ /sitemap.xml 15m 30d
├ ƒ /sitemaps/[name]
├ /tags/[slug] 15m 30d
│ ├ ◐ /tags/[slug] 15m 30d
│ └ ○ /tags/fixture 15m 30d
├ /topics/[slug] 15m 30d
│ ├ ◐ /topics/[slug] 15m 30d
│ └ ○ /topics/essays 15m 30d
├ ○ /work 15m 30d
└ /work/[slug] 15m 30d
```

Build with the backend down (`SKIP_BACKEND_WAIT=1`): the build succeeds; these 5b routes compile as dynamic (ƒ) instead of static: `/about`, `/experience`, `/initiatives`, `/services`, `/contact`, `/resume.pdf`, plus the other content routes. The pages render on request, and the outage copy is shown when the backend cannot answer. Full output: `/tmp/claude-1000/-home-adesina-olagunju-Documents-adesinaolagunju/dd17a704-6a00-48f2-b2fe-9bf5f303f76d/scratchpad/p5b-routes-down.txt`.

## Redirects

Permanent (308) in `next.config.ts`, anchors kept where the section exists. Every one is tested in `about-experience-services.spec.ts` (status 301 or 308, exact `Location`). All 15 pass.

| From | To |
| --- | --- |
| `/profile` | `/about` |
| `/my-story` | `/about#story` |
| `/journey` | `/about#timeline` |
| `/philosophy` | `/about#philosophy` |
| `/vision` | `/about#philosophy` |
| `/influences` | `/about#influences` |
| `/education` | `/experience#education` |
| `/skills` | `/experience#skills` |
| `/certifications` | `/experience#credentials` |
| `/resume` | `/experience` |
| `/teaching` | `/initiatives#teaching` |
| `/speaking` | `/initiatives#speaking` |
| `/media` | `/initiatives#media` |
| `/knowledge` | `/` |
| `/api/resume/:slug` | `/resume.pdf` |

Next keeps the `#anchor` in the `Location` header, which the test checks.

## Build guard

- `npm run build` runs `prebuild` → `scripts/wait-for-backend.mjs`. It polls `${PUBLIC_BACKEND_URL or BACKEND_URL}/api/v1/health/ready` every 5 s for up to 120 s.
- With no backend and no `SKIP_BACKEND_WAIT`: exit 1 after 115 s (24 attempts) with "Backend did not wake up; refusing to build a non-static site. Set SKIP_BACKEND_WAIT=1 to override."
- With the fixture up: "Backend ready after 1 attempt(s). Building."
- `SKIP_BACKEND_WAIT=1` skips the wait. CI sets it on the build step; the production and staging builds must not set it.
- Unit tests (`tests/unit/wait-for-backend.test.ts`): succeeds on 200 after retries, counts network errors, fails with the message after the timeout, CLI skips with `SKIP_BACKEND_WAIT=1`, CLI succeeds against a local 200, CLI refuses without a URL.

## Generated API types

- `npm run gen:api` runs `manage.py spectacular --validate` and `openapi-typescript`. `npm run gen:api:check` fails when the committed file is out of date. The file is regenerated and committed. The 5a hand edits are replaced: for example `PublicArticleDetail` is now `PublicReadingArticle` in `lib/public-articles.ts`.
- CI runs `gen:api:check` in the frontend job after installing the backend requirements.

## Playwright hygiene

- The fixture backend is no longer reused (`reuseExistingServer: false`). Global setup posts to `/__fixture/reset`. The about/experience spec restores the state in `afterAll`.
- A full clean run: 62 passed on a fresh build (`p5b-e2e-clean.log`).

## Outage measurement

Fresh `next start` process, fixture backend at `503`, on a fresh backend-up build with no e2e run before it (`p5b-build-UP-clean`):

| Route | Status | Time | Content |
| --- | --- | --- | --- |
| `/` | 200 | 0.156 s | homepage |
| `/about` | 200 | 0.018 s | sections, JSON-LD |
| `/experience` | 200 | 0.015 s | sections |
| `/initiatives` | 200 | 0.013 s | sections |
| `/services` | 200 | 0.014 s | cards |
| `/contact` | 200 | 0.013 s | form |
| `/resume.pdf` | 200 | 0.040 s | `application/pdf`, 16 bytes (fixture PDF) |
| `/work`, `/insights`, `/gallery`, `/topics/essays` | 200 | 0.014–0.026 s | content |

Not measured here: the backend-down build served by a fresh process (the routes render on request).

## Unsure items and deviations

1. **About key needs introduction content.** The spec says About needs the live profile. The backend keeps the earlier rule (bio or identity sections), because a bare `/about` would show only a name, and the existing test covers it. Say if you want the key for every live profile.
2. **No `#pillars` section.** The identity payload has no pillar kind, so the section is omitted rather than invented.
3. **Influence note wording.** The only existing wording was in the Studio editor ("Influence does not imply endorsement."). I used that sentence on `/about`.
4. **Service `summary` is `contribution`.** No second text field was added. The public payload exposes `contribution` as `summary`. `technologies` is a text field (one per line), not a relation.
5. **Disk route cache is shared with e2e.** Next writes rendered routes to `.next/server/route-cache`, and a fresh process serves what is there. The e2e disabled-PDF test wrote a 404 that a later process served until regeneration. The outage numbers above come from a fresh build with no e2e run before them. After an e2e run, `/insights` returned 500 once under outage in a fresh process, and I did not reproduce it on a fresh build. I do not have a confirmed root cause for that. Local runs need `rm -rf .next` plus a rebuild before measuring; CI always builds fresh.
6. **CI gen:api:check is untested on GitHub.** I ran `npm run gen:api:check` locally with the backend environment, not in the CI job. The frontend job has no PostgreSQL service; the schema export ran locally with the disposable database settings.
7. **identity-page.tsx** still exports `IdentityPageContent` for the Studio preview. The old identity routes, the nav, and `IdentityPage` are gone.
8. **Route-cache expiry test.** The disabled-PDF test relies on a Studio write (visibility toggle) to expire the public tags. That is the path the production code uses.
9. **Scripts and fixture.** `frontend/scripts/capture-*.mjs` from 5a still reference old URLs (unchanged, noted in 5a).

## Verification commands

- Backend: `python manage.py test tests` (189 OK); `check`; `makemigrations --check`; migrate 0032 ↔ 0035 on the disposable DB; seeded `0033` print.
- Frontend: `npm run typecheck`; `npm run lint` (0 warnings); `npx vitest run` (55 pass); `npm run build` with the fixture up (guard passed) and with `SKIP_BACKEND_WAIT=1` (backend down); `npx playwright test` (62 pass on a fresh build); `npm run gen:api:check`.
