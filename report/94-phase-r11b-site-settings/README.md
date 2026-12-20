# 94 — Phase R11 part 2: the primary profile, Settings › Site, deleting old profiles, where messages go

- **Date:** 19–20 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). R11 part 2 of 3.
- **Plan:** `report/72-ui-ux-redesign-proposal/11-no-code-product-for-any-owner.md` §1 (which profile, site
  address, contact receiver, debug profiles); roadmap row R11.
- **Database:** **migration 0049** (`SiteProfile.is_primary` with "only one", `SiteSettings.notification_email`, and a
  data step that marks the current profile primary). Not applied to any real database. No deploy, no commit.

---

## 1. What you get

**Studio › Settings has a new tab, Site.** Searching for "profiles", "domain", "email" or "notifications" finds it.

- **Address:**
  - shows your site's address;
  - explains that the address is set in your hosting (`NEXT_PUBLIC_SITE_URL`), not here. A new domain also needs
    changes at the domain registrar and the host, and a rebuild (§4).
- **Profiles:**
  - every profile, the **Primary** one first, with its status and what it holds ("3 articles · 1 profile section");
  - your site shows the primary profile, and every Studio screen edits it;
  - **Make primary** works only for a published profile: a draft would take the site offline;
  - **Delete** removes a profile that is not the primary one, with everything in it. You type its name (for example
    "debug-1") to confirm. Images stay in the media library, and the dialog says the delete cannot be undone. This is
    how to clear the five leftover test profiles report 72 found.
  - If your hosting still has `SITE_PROFILE_SLUG`, the tab explains it:
    - when it names the primary profile: "you can remove that setting";
    - when it names another profile: a warning that the site shows that one, with a **Make … primary** button;
    - when it names a profile that does not exist: a warning that the site shows nothing.
- **New messages:**
  - whether email sending is set up, and which address messages are sent from. Secrets are never shown;
  - where messages go now. The address from your hosting is shown half hidden ("o•••@example.com");
  - **Send new messages to:** an address of your choice. Empty means the hosting address (`CONTACT_RECEIVER_EMAIL`).

**Behind the scenes, three fixes:**
- **The Studio always edits the primary profile.** Every Studio screen took the first profile in a list ordered by
  "most recently updated". With several profiles, saving an old test profile would have switched the whole Studio
  to it.
- **Every public page uses the same profile.** Ten backend endpoints (home page, work, articles, gallery, search,
  features and others) took "the first published profile" in no fixed order. With several published profiles, some
  pages could show a different person from the rest. All of them now use the primary profile.
- **`SITE_PROFILE_SLUG` is optional.** Without it, the public site asks the backend for the primary profile. With
  it, nothing changes: it still wins, so your current deployment behaves exactly as before.

## 2. What was built

| Area | Files |
|---|---|
| Model and migration | `backend/core/models.py`; `core/migrations/0049_primary_profile_and_notification_email.py`. The data step marks as primary: the backend's `SITE_PROFILE_SLUG` profile if set, else the oldest published profile (what those endpoints effectively showed), else the oldest profile. The database allows only one primary profile (a partial unique constraint). |
| Which profile (backend) | `backend/core/site_profile.py` (new). `public_site_profile()`: the primary profile while it is published, never another one; before any is primary, the oldest published one. One query. `primary_profile()` for the Studio. Ten `SiteProfile.public.first()` calls in eight files now use it. The Studio's profile list (`/admin/profiles`) is ordered primary first. The readiness check "This is the profile your site shows" follows the same rule. |
| Endpoints (backend) | `backend/core/site_admin_views.py` (new): `GET /api/v1/public/primary-profile`; owner-only `GET /api/v1/admin/site`, `POST …/site/profiles/<id>/primary` (revision-checked, published only), `DELETE …/site/profiles/<id>` (revision, typed name, never the primary; one transaction), `PATCH …/site/delivery`. Deleting runs in rounds, because some links protect their target (a job protects its organisation, a skill its group, the edit log its profile). It removes the profile's media uses, never the images. |
| Contact email | `backend/core/contact_views.py`: `notification_receiver()`: the Studio address, else `CONTACT_RECEIVER_EMAIL`. The sender stays the environment's verified address. |
| Which profile (frontend) | `frontend/lib/site-profile.ts` (new): `siteProfile()`, cached with the site. It uses `SITE_PROFILE_SLUG` if set, else the primary-profile endpoint, with the same results as every other public read (not found, deferred during a build). Used by `public-site.ts`, `public-theme.ts`, `seo.ts`, `public-features.ts`, `public-pages.ts`, `discovery.ts`, `public-speaking-library.ts` and `app/resume.pdf/route.ts`. `scripts/check-deploy-env.mjs` no longer requires `SITE_PROFILE_SLUG`; it only checks that a set value is valid. |
| Proxy | `app/api/studio/site/route.ts` (GET adds the override slug and the site address; PATCH for the email); `app/api/studio/site/profiles/[id]/route.ts` (DELETE); `…/[id]/primary/route.ts` (POST). All mutations are CSRF-checked with bodies of at most 4 KB. Changing the primary profile refreshes the whole public cache; saving the email refreshes nothing (`lib/public-revalidation.ts`, which now also skips the import preview). |
| Screen | `frontend/lib/site-admin.ts` (wording, pure); `frontend/components/admin/site-panel.tsx`; the Site tab in `settings-page.tsx`; search keywords in `studio-nav.ts` |
| e2e fixture | `tests/e2e/fixture-backend.mjs`: the primary-profile endpoint, Settings › Site with one extra test profile, delete and email |
| Styles | `frontend/app/globals.css`: `.site-*`, tokens only |

## 3. Tests

| Check | Result |
|---|---|
| Backend | **348 OK** (340 before; +8). New `tests/test_site_admin_r11.py` (8): the migration's choice (the env slug, the oldest published, skipping a draft); the public site and home page follow the primary profile, show nothing when it is a draft, and use the oldest published before any is primary; the Studio list puts the primary first even when another profile was saved last; the Site payload, with the hosting address half hidden; make primary refuses a draft and a stale revision; delete refuses the primary profile, a wrong name and a stale revision, then removes a profile with protected links (jobs with an organisation, skills with a group, the edit log, a portrait use) while keeping the image and the other profile's content; the message address, its fallback and a bad address; anonymous callers. `test_ci_permissions` now counts 77 mutation endpoints (+3). The home page's query-count test still passes (the primary lookup is one query). `makemigrations --check`: no changes. `gen:api:check`: up to date. |
| Frontend unit (Vitest) | **349 passed** (341 before; +8). New `tests/unit/site-admin.test.tsx` (8): `SITE_PROFILE_SLUG` wins without asking the backend; otherwise the primary profile, not found when none, and an unexpected answer is refused rather than put in a URL; the wording of contents, the override notice (same, other, missing) and the message address; the panel listing, making a profile primary, deleting only after typing the name, the override warning and saving the address. `deploy-env.test.ts` now checks that the slug is optional but must be valid. |
| Playwright e2e | New `site-settings-r11.spec.ts` (4 tests): the primary profile and the override note, deleting the test profile after typing its name; the read-only address and saving a message address (kept after a reload); the public home page still shows the fixture profile; axe in light and dark: **0 serious or critical findings.** **Full suite: 250 passed, 0 failed, 10 skipped** (all 260 tests). |
| `tsc`, `eslint`, `lint:colours` | clean |

## 4. Decisions
- **The site address stays in the hosting settings.** A Studio field would only change links and the sitemap while
  the domain itself still needs DNS and hosting changes. `NEXT_PUBLIC_SITE_URL` is also fixed into the build, and the
  CSRF and contact-form origin checks depend on it. The tab shows the address and explains where it is set.
- **`SITE_PROFILE_SLUG` still wins when set**, so this change cannot move your live site. Remove it from Vercel when
  you are happy; the tab says when that is safe.
- **A primary profile that is a draft shows nothing, never another profile.** Showing an old test profile instead
  would be worse than an empty site.
- **Only a published profile can be made primary, and the primary profile cannot be deleted.**
- **Deleting a profile deletes its content but not its images.** Images can be shared, and the media library has its
  own delete.
- **No "send a test email" button.** It would send real email. It can be added if you want it.
- **The message address belongs to the primary profile's contact settings,** next to the public contact email.

## 5. Screenshots (`assets/`)
- `01-site-settings.png`: the Site tab, with the override note and the test profile.
- `02-delete-profile.png`: the delete dialog with the name typed.
- `03-site-settings-dark.png`
- `04-site-settings-phone.png`

From the fixture backend, which sets `SITE_PROFILE_SLUG=fixture`.

## 6. Warnings
1. **The session was interrupted** (the laptop was switched off) before the final checks, and `/tmp` was cleared, so the
   test database and the e2e copy were rebuilt. Afterwards, on an idle machine:
   - backend **348 OK**;
   - unit **349 passed**;
   - e2e **250 passed, 0 failed, 10 skipped** in 11.8 minutes: all 260 tests in 53 files.

   Earlier reports counted 252 to 256 because the old scratch copy also held screenshot-only capture specs, which the
   reboot deleted. A full unit run before the interruption had 4 timeouts (three Work editor tests and the contact
   form): an e2e build was compiling at the same time. They pass on an idle machine.
2. **Migration 0049 is not applied anywhere real.** When it runs on production, check Settings › Site: the profile
   marked Primary should be yours. If your backend's environment has no `SITE_PROFILE_SLUG`, the oldest published
   profile is chosen. If that is a test profile, use **Make primary** on yours before deleting anything.
3. **The path without `SITE_PROFILE_SLUG` is tested in unit and backend tests, not in e2e.** The e2e build sets it
   to `fixture`, and a second build without it would double the run time. When you remove it from Vercel, open the
   home page and one other page to check.
4. The résumé PDF's download name is still fixed in code ("Adesina-Olagunju-Resume.pdf"). For other owners it
   should come from the profile: a small follow-up.
5. The `opencode` file at the repository root shows as modified. It was not touched.

## 7. Owner actions
- After deploying (when you decide to): open Settings › Site, check which profile is Primary, delete the test
  profiles, and optionally set "Send new messages to".
- Then remove `SITE_PROFILE_SLUG` from the hosting settings if you like (§6.3).
- Commit when you are happy.

## 8. Next: R11 part 3
- the first-run setup wizard at `/admin/setup`, protected by a one-time `SETUP_TOKEN` and closed for good once an
  owner account exists (system check, account, about you, what the site is for, look, contact, optional import,
  go live);
- in-app help: a "?" beside each Studio section that explains where it appears on the public site;
- the résumé PDF file name from the profile (§6.4).
