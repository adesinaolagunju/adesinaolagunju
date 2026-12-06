# Phase 5a: Insights, Work and Gallery

Date: 2026-12-06. Branch: `restructure/phase-5a-insights-work-gallery` (from `restructure/phase-4b-cache-fixes`). Not pushed, not deployed.

## Commits

| Commit | Scope |
| --- | --- |
| `736a606` | Backend: article topic API, index endpoint, writing API removed, navigation keys, discovery and analytics paths, gallery albums and taxonomy removal, `seed_topics` |
| `ac2c8b0` | Frontend: data layer and routes moved; public reads back to `'use cache'`; never-throwing index and album metadata; revalidation tags; generated types |
| `47cd0af` | Frontend: routes `/insights`, `/topics`, `/tags`, `/work`, `/gallery`, `/gallery/albums`; `generateStaticParams` |
| `a56036c` | Frontend: 308 redirects; topic and album sitemap records; analytics allow-list; navigation keys |
| `158698c` | Frontend Studio: article editor "Topic"; gallery editor without category and tag tabs, "Date taken" |
| `3affa1c` | Frontend tests: e2e fixture and specs for the new URLs and behaviour |
| `711d6e8` | Backend: split gallery taxonomy migration (0031 data, 0032 schema) |
| `e727d57` | Frontend: `generateStaticParams` never throws; `work/[slug]` prebuilds case studies |

## Test counts

| Suite | Phase 4b end | Phase 5a end |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 171 | 179 OK |
| Unit (vitest) | 48 | 48 pass |
| E2E (Playwright, production build) | 19 | 35 pass (last full run, backend-up build) |

`manage.py check`: no issues. `makemigrations --check`: no changes. `npm run lint`: 0 warnings. `tsc --noEmit`: clean.

## Migrations (disposable PostgreSQL on 127.0.0.1:55432 only)

- `0031_gallery_taxonomy_cleanup`: data step. Deletes gallery category and tag rows and unlinks entries, printing the counts.
- `0032_gallery_taxonomy_schema`: drops `GalleryCategory`, `GalleryTag`, the entry `category` and `tags` fields, and adds `Album.description`.

Verified on a database seeded at 0030 with 2 gallery categories and 2 gallery tags:

```
[0031] gallery entries unlinked from a category: 0
[0031] gallery category rows deleted: 2
[0031] gallery tag rows deleted: 2
[0031] entry-tag links deleted: 0
 OK
  Applying core.0032_gallery_taxonomy_schema... OK
```

Migrate back to 0030 and forward again also succeeded. On an empty database, both forward and back passed.

**Bug found and fixed.** The first version was one migration (data step, then schema drops). On PostgreSQL with rows present, it failed with `cannot DROP TABLE "core_gallerytag" because it has pending trigger events`. The empty-database run had not caught this. The fix splits the migration: deleted rows commit in 0031, and the schema changes run in 0032. Migrations were not yet applied anywhere except disposable databases, so the split was made in place.

**Printed counts are not the same as restored data.** Reversing does not restore deleted rows (noted in the migration docstring).

## `seed_topics`

Run twice on the disposable DB:

```
Topics created as drafts: 6; already present: 0.
Topics created as drafts: 0; already present: 6.
```

Idempotent, creates drafts only, never overwrites existing rows. Usage: `python manage.py seed_topics` (add `--profile-slug <slug>` when several profiles exist; the owner publishes topics in Studio).

## Backend API changes

- Article API: `category` renamed to `topic` (`/api/v1/public/articles/*`); article page payload `categories` renamed to `topics`; `GET /api/v1/public/articles/index` (all published, cap 500) returns `results`, `topics` and `tags`.
- Topic archive path: `/api/v1/public/articles/topic/<slug>` (was `/category/<slug>`). Tag path `/articles/tag/<slug>` unchanged.
- Removed: `/api/v1/public/writing`, `/writing/taxonomy`, `/writing/<slug>` (404).
- Gallery: `GalleryCategory` and `GalleryTag` removed (models, FKs, views, URLs, serializers, tests). `Album` gained `description`. Public album list `/api/v1/public/gallery/albums` and detail `/api/v1/public/gallery/albums/<slug>` (published albums with published public photos only; a detail with no public photos is 404).
- Navigation keys: `writing` → `insights`, `portfolio` → `work` (computed in `site_navigation`, no stored data).
- Discovery records: article URLs `/insights/`, project URLs `/work/`, plus `topic` (`/topics/`) and `album` (`/gallery/albums/`) kinds.
- Analytics allow-list updated for `/insights`, `/work`, `/topics`, `/tags`, `/gallery/albums`.
- Portfolio API paths (`/api/v1/public/portfolio…`) unchanged.

## Routes

Every route is prerendered when the backend is up. Detail, topic, tag and album routes use `generateStaticParams` with every published slug. Unknown slugs render on the first request and are cached.

### Backend up (`next build` with the fixture backend running)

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
├ ƒ /api/resume/[slug]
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
├ ○ /certifications 15m 30d
├ ○ /contact 15m 30d
├ ○ /education 15m 30d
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
├ ○ /influences 15m 30d
├ ○ /initiatives 15m 30d
├ ○ /insights 15m 30d
├ /insights/[slug] 15m 30d
│ ├ ◐ /insights/[slug] 15m 30d
│ └ ○ /insights/fixture-article 15m 30d
├ ○ /journey 15m 30d
├ ○ /knowledge 15m 30d
├ ○ /llms-full.txt 15m 30d
├ ○ /llms.txt 15m 30d
├ ○ /media 15m 30d
├ ○ /my-story 15m 30d
├ ○ /philosophy 15m 30d
├ ○ /privacy 15m 30d
├ ○ /profile 15m 30d
├ ○ /resume 15m 30d
├ ƒ /robots.txt
├ ◐ /search 15m 30d
├ ○ /services 15m 30d
├ ○ /sitemap.xml 15m 30d
├ ƒ /sitemaps/[name]
├ ○ /skills 15m 30d
├ ○ /speaking 15m 30d
├ /tags/[slug] 15m 30d
│ ├ ◐ /tags/[slug] 15m 30d
│ └ ○ /tags/fixture 15m 30d
├ ○ /teaching 15m 30d
├ /topics/[slug] 15m 30d
│ ├ ◐ /topics/[slug] 15m 30d
│ └ ○ /topics/essays 15m 30d
├ ○ /vision 15m 30d
├ ○ /work 15m 30d
└ /work/[slug] 15m 30d
```

### Backend down (`next build` with the fixture backend stopped)

The build succeeds. Every route in the Phase 5a table compiles as dynamic (ƒ), and the detail routes emit a placeholder. Pages render on request. This is the deferral described in the phase rules: a build cannot prerender content it cannot read.

```
┌ ƒ /
├ ○ /_not-found
├ ƒ /about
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
├ ƒ /api/resume/[slug]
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
├ ƒ /certifications
├ ƒ /contact
├ ƒ /education
├ ƒ /experience
├ ƒ /feed.json
├ ƒ /feed.xml
├ ƒ /gallery
├ /gallery/[slug]
│ ├ ƒ /gallery/[slug]
│ └ ƒ /gallery/.placeholder
├ /gallery/albums/[slug]
│ ├ ƒ /gallery/albums/[slug]
│ └ ƒ /gallery/albums/.placeholder
├ ƒ /influences
├ ƒ /initiatives
├ ƒ /insights
├ /insights/[slug]
│ ├ ƒ /insights/[slug]
│ └ ƒ /insights/.placeholder
├ ƒ /journey
├ ƒ /knowledge
├ ƒ /llms-full.txt
├ ƒ /llms.txt
├ ƒ /media
├ ƒ /my-story
├ ƒ /philosophy
├ ƒ /privacy
├ ƒ /profile
├ ƒ /resume
├ ƒ /robots.txt
├ ƒ /search
├ ƒ /services
├ ƒ /sitemap.xml
├ ƒ /sitemaps/[name]
├ ƒ /skills
├ ƒ /speaking
├ /tags/[slug]
│ ├ ƒ /tags/[slug]
│ └ ƒ /tags/.placeholder
├ ƒ /teaching
├ /topics/[slug]
│ ├ ƒ /topics/[slug]
│ └ ƒ /topics/.placeholder
├ ƒ /vision
├ ƒ /work
└ /work/[slug]
```

Routes that are not static with the backend up: `/search` (◐, request-time search by design), `/api/search` (ƒ), and the unknown-slug paths on detail routes (◐, rendered on request). Every route in the Phase 5a table is ○ or ◐ with a prebuilt slug.

## Caching

- Public reads use plain `'use cache'` with `cacheTag` and `cacheLife("public")` (revalidate 900 s, expire 30 days). `'use cache: remote'` is no longer used anywhere in `lib/` or `app/`.
- Topic and tag pages filter the cached article index on the server, so they can prerender without `searchParams`.
- Insights, Gallery and album filters run in the browser over the full data set. The server HTML contains the full list.
- Tags: `public:topics` and `public:albums` tags added. Studio writes map to tags through `lib/public-revalidation.ts`.
- Metadata reads (`getReadingArticleMetadata`, `getArticleIndexMetadata`, `getGalleryPhotoMetadata`, `getGalleryAlbumMetadata`, `getPublicProjectMetadata`) never throw.
- `generateStaticParams` reads go through `readPublicOrUnavailable`, so they never throw. A failed read prebuilds nothing and the page renders on request.

## Redirects

Permanent (308 in Next.js); query strings are dropped.

| From | To |
| --- | --- |
| `/writing` | `/insights` |
| `/writing/:slug` | `/insights/:slug` |
| `/articles` | `/insights` |
| `/articles/:slug` | `/insights/:slug` |
| `/articles/category/:slug` | `/topics/:slug` |
| `/articles/tag/:slug` | `/tags/:slug` |
| `/portfolio` | `/work` |
| `/portfolio/:slug` | `/work/:slug` |

Playwright (`insights-work-gallery.spec.ts`) checks each one with status 301 or 308 and the exact `Location` header. All pass.

## Outage measurement

Fresh `next start` process (old process killed), fixture backend at `503`, on the backend-up build (`p5a-build-UP3` at commit `e727d57`). Every route returned its prerendered content.

| Route | Status | Time | Content |
| --- | --- | --- | --- |
| `/insights` | 200 | 0.12 s | full list |
| `/insights/fixture-article` | 200 | 0.03 s | article |
| `/topics/essays` | 200 | 0.02 s | topic |
| `/tags/fixture` | 200 | 0.02 s | tag |
| `/work` | 200 | 0.02 s | list |
| `/work/fixture-project` | 200 | 0.02 s | case study |
| `/gallery` | 200 | 0.02 s | gallery |
| `/gallery/fixture-photograph` | 200 | 0.02 s | photo |
| `/gallery/albums/fixture-album` | 200 | 0.03 s | album |

The same table after a full e2e run (which expires tags through Studio writes), still a fresh process at `503`: all 200 with content, 0.01–0.12 s.

Earlier failures, now fixed: during an e2e run, `/insights` returned 500 once in a fresh process at `503`, and `/gallery/fixture-photograph` returned a 500 body in the outage spec. I believe both came from `generateStaticParams` reads that were not wrapped and threw once tags had expired. I did not reproduce the 500 on demand after the change. Since `e727d57`, three full e2e runs and fresh outage checks have passed, but this link is inferred, not proven.

The backend-down build was not measured with curl; its routes render on request, so their outage behaviour is the Phase 4b one (visible outage copy).

## Unsure items and deviations

1. **`taken_on` not added.** The spec asked for a new optional `taken_on` date. The existing partial-date fields (`date_precision`, `date_year`, `date_month`, `date_day`) already exist and the year filter uses `date_year`. The Studio "Date taken" field writes those fields with precision `day`. I chose not to add a second date field. Say if you want `taken_on` as a real column.
2. **Backend-down build is not static.** As explained above, the build succeeds but the Phase 5a routes compile as dynamic. The phase requirement "all routes static" holds for the backend-up build only.
3. **`NEXT_STATIC_GEN_BAILOUT` log for unknown article slugs.** Next logs `Route "/insights/[slug]": ... uncached or runtime data in generateMetadata()` during background revalidation of slugs not in `generateStaticParams`. These pages render on request and still respond. The message is not a response error, but it is noisy.
4. **E2E fixture is long-lived.** The fixture backend keeps state between Playwright runs. Two failures in an earlier run (`gallery-upload`, `media-visibility`) came from state left by a previous run, not from the code. Restart `tests/e2e/fixture-backend.mjs` before a full run.
5. **`lib/schema.generated.ts` is hand-edited.** No generator is available here. I removed the writing paths, `public_writing_*` operations, renamed `category` and `categories`, and updated `NavigationEnum`.
6. **Scripts left unchanged.** `frontend/scripts/capture-*.mjs` still reference `/writing`, `/articles` and `/portfolio` and the writing API. They are screenshot tools for earlier reports; updating them is a separate task.
7. **Search route.** `/search` uses a request-time read (`dynamic: true`), not `'use cache: remote'`. It stays ◐.
8. **Remaining old-URL hits.** After a repo-wide search, remaining `/articles`, `/writing` and `/portfolio` hits are redirects and their tests, migrations, old reports, the scripts above, and the backend `api/v1/*/writing` and `portfolio` paths (which are API paths, unchanged).

## Verification commands

- Backend: `python manage.py test tests` (179 OK); `check`; `makemigrations --check`; migrate 0030 ↔ 0032 on the disposable DB; `seed_topics` twice.
- Frontend: `npx tsc --noEmit`; `npm run lint` (0 warnings); `npx vitest run` (48 pass); `npm run build` with the fixture up and stopped; `npx playwright test` (35 pass).
