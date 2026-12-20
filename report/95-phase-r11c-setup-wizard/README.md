# 95 — Phase R11 part 3: the first-run setup wizard, in-app help, the résumé file name

- **Date:** 20 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6). R11 part 3 of 3: **R11 is done.**
- **Plan:** `report/72-ui-ux-redesign-proposal/11-no-code-product-for-any-owner.md` §2 (setup wizard), §5 (contextual
  help), §6 (wizard security); report 94 §6.4 (the PDF name); roadmap row R11.
- **Database:** no migration. New optional backend setting `SETUP_TOKEN`. No deploy, no commit.

---

## 1. What you get

**A new owner can launch without code.** They deploy the app, set `SETUP_TOKEN` in the backend's settings and open
`/admin/setup`. Nobody needs to run `manage.py createsuperuser` any more.

The wizard has nine short steps:
1. **Setup token:** paste the token from the backend settings. The server checks it.
2. **System check:** ✓ or ⚠ for the database, sign-in keys, image storage (Cloudinary), email (Resend) and the site
   address. It says what each missing item means ("messages are still saved in your inbox, but you will not get an
   email"). It shows only ✓/✗, never a key. A missing required item blocks Continue.
3. **Your account:** username, email, password (with confirmation). Django's password rules apply.
4. **About you:** name, headline, short bio, location.
5. **What is this site for?** Get hired, Win clients, Teach, Write, Speak, Share photography. This switches on the
   matching optional sections and picks a home-page layout. For example, "Win clients" turns on testimonials, prices
   and FAQ, with the Consultant layout.
6. **Look and feel:** the four theme presets with colour swatches. Every preset passes the contrast checks.
7. **Contact and social:** contact email (and whether to show it), WhatsApp number, and up to eight social profiles
   with the platform picker.
8. **Quick start:** explains importing from LinkedIn or JSON Resume, with an option to go straight to Import
   afterwards.
9. **Publish:** a summary, then **Keep it private while I edit** (the default) or **Go live now**.

**When it finishes,** the owner is signed in automatically. A last screen lists the next steps:
- turn on two-factor sign-in;
- add a portrait;
- import your experience;
- remove `SETUP_TOKEN`.

If the backend refuses an answer (a common password, say, or a GitHub link that isn't on github.com), the wizard
goes back to that step with the message. Every other answer is kept.

**Setup closes for good** once the site has an owner. After that, `/admin/setup` says "Setup is finished" and links
to sign-in, whatever token is offered. On a fresh install, the sign-in page shows a "Set up your site" link.

**In-app help.** Every Studio screen now has a **?** beside its title in the top bar. It opens a short panel with:
- what the screen is for;
- **where it appears** on your site, with links that open the public page (or "Only in the Studio");
- two or three tips, such as "Shown only when Testimonials is switched on in Features".

**The résumé PDF is named after the profile.** It was hard-coded as "Adesina-Olagunju-Resume.pdf". Your file name
doesn't change, because it comes from your display name; another owner gets their own name.

## 2. What was built

| Area | Files |
|---|---|
| Setup endpoints (backend) | `backend/core/setup_views.py` (new): `GET /api/v1/admin/setup/status` (`open` / `closed` / `unconfigured`, nothing else); `POST …/setup/check` (token → system check and the choices: purposes, theme presets, platforms); `POST …/setup/complete` (token → creates the owner and the site). The site is built with the existing services and presets: `create_profile`, primary flag, contact settings, `SiteTheme` + first version, `HomeLayout` preset, `SiteFeatures`, published `SocialLink`s. Routes in `core/urls.py`. `SETUP_TOKEN` in `config/settings.py` and `.env.example`. |
| PDF name (backend) | `backend/core/career_views.py`: `resume_filename()` ("Ada-Example-Resume.pdf", ASCII letters and digits only, at most 60 characters, else "Resume.pdf"). |
| Proxy (frontend) | `frontend/lib/setup.ts` (server-only, internal secret); `frontend/app/api/setup/[action]/route.ts`: GET status; POST check and complete, same-origin and CSRF checked, bodies of at most 16 KB. Backend failures become a plain "the server did not answer". |
| Wizard (frontend) | `frontend/lib/setup-wizard.ts` (steps, browser checks, error routing, request body; pure); `frontend/components/admin/setup/setup-wizard.tsx`; `frontend/app/(admin)/admin/setup/page.tsx`. The sign-in page (`app/(admin)/admin/page.tsx`) links to setup when it is open. |
| Help (frontend) | `frontend/lib/studio-help.ts` (text for all 22 screens); `frontend/components/admin/studio-help.tsx` (the ? popover); one line in `studio-shell.tsx`. |
| PDF name (frontend) | `lib/public-fetch.ts`: `pdfFilename()` keeps the backend's name only if it is a plain `letters-digits-dashes.pdf`; `app/resume.pdf/route.ts` uses it. |
| e2e fixture | `tests/e2e/fixture-backend.mjs`: setup status, check and complete (closed by default; `/__fixture/setup` opens it). The PDF is now named "Fixture-author-Resume.pdf". |
| Styles | `frontend/app/globals.css`: `.setup-*`, `.studio-help*`, tokens only |

## 3. Tests

| Check | Result |
|---|---|
| Backend | **360 OK** (348 before; +12). New `tests/test_setup_r11.py` (12): every endpoint needs the internal secret; the state (open on a fresh database with a 32+ character token, unconfigured with a short or missing token, closed once an owner or any profile exists; a plain non-owner account does not close it); a wrong or missing token is refused and reveals nothing; the check shows ✓/✗ without any secret or the token; `complete` builds the owner, the primary profile, settings, theme (with its version), the Consultant layout, features and the social link from the answers, and then setup is closed (the same token is refused); "keep private" makes a draft the public site doesn't show; eight kinds of bad answer give field messages and create nothing (Django's password rule comes through readably, social errors read "Link 1: …", the password is never echoed); the state is checked again inside the lock; rate limiting; the PDF name (accents, quotes, line breaks, non-Latin names, length) and the public PDF header. `test_ci_permissions` now counts 79 mutation endpoints (+2). `makemigrations --check`: no changes. `gen:api:check`: up to date. |
| Frontend unit (Vitest) | **358 passed** (349 before; +9). New `tests/unit/setup-wizard.test.tsx` (8): error routing and steps; browser checks, and the request never contains the confirmation; the unconfigured and closed screens; a wrong token; the whole walk-through (a missing name is caught, focus moves to each step's heading, the backend refuses the password, the wizard goes back with every other answer kept, then finishes, sends the expected answers and signs in); help exists for every Studio screen and every link is a site path; the ? panel. `public-fetch.test.ts` +1: the PDF name is kept only when it is plain. |
| Playwright e2e | New `setup-wizard-r11.spec.ts` (4 tests): closed by default, no setup link on sign-in, and a cross-site POST is refused; the full wizard from the sign-in link (wrong token, two refused answers fixed on their steps, the stored answers never contain the password, signed in to the Dashboard, then closed); no sideways scrolling at 360 px; the ? help on Work and Settings with Escape to close. axe on the system check, the look step and the help panel: **0 serious or critical findings.** `about-experience-services.spec.ts` now expects the profile-named PDF. **Full suite: 255 passed, 0 failed, 10 skipped** in 6.6 minutes (265 tests: 260 before, 4 new, plus the screenshot-only capture spec in the scratch copy). |
| `tsc`, `eslint`, `lint:colours` | clean |

## 4. Decisions
- **Setup opens only on a truly fresh database:** no superuser and no profile at all. If profiles exist without an
  owner, something is wrong, and the wizard must not adopt or overwrite them. The fix there stays
  `createsuperuser`.
- **The token lives only in the backend's settings** and must be at least 32 characters, or the wizard stays
  switched off ("unconfigured", with instructions). The browser sends it with each step and the server compares it
  in constant time; it is never stored in the browser or returned.
- **Closed forever means the database decides,** not a flag that could be reset: the check is "does an owner
  exist?". It runs again inside a PostgreSQL advisory lock, so two browsers can't both create an owner.
- **The wizard's error messages are shown as written,** bypassing the generic "Enter a valid value." masking (as
  R11 part 1 did for import). They are fixed strings and Django's password rules; submitted values are never echoed.
- **No portrait upload, two-factor setup or import inside the wizard.** Each needs a signed-in session and the media
  pipeline. The wizard signs the owner in at the end and links to each one.
- **Keep private is the default.** The roadmap says the site stays private until "Go live".
- **Help is text with links to the live page, not screenshots.** Screenshots would go out of date with every theme
  change. A link shows the real page in the owner's own look.

## 5. Screenshots (`assets/`)
- `01-setup-token.png`: step 1.
- `02-system-check.png`: ✓ and ⚠ with plain explanations.
- `03-purpose.png`: what the site is for.
- `04-look.png`: theme presets with swatches.
- `05-contact-phone.png`: contact and social on a phone (390 px).
- `06-publish.png`: the summary and the private / live choice.
- `07-done.png`: the next steps after setup.
- `08-studio-help.png`: the ? help on the Work screen.

All taken from the fixture backend.

## 6. Warnings
1. **The wizard has not run against a real, fresh deployment.** e2e uses the fixture backend. The real backend path
   (creating the user, the profile and all starting rows in one transaction) is covered by the 12 backend tests on
   PostgreSQL. Try it once on a throwaway deployment before telling another owner to use it.
2. **The rate limit is shared.** Like sign-in, it counts by the address the backend sees, which is the frontend
   server. In practice that means 10 setup requests a minute in total. That is fine for one owner setting up, and
   the 32+ character token is what actually stops guessing.
3. **The help text is written by hand.** A unit test makes sure every Studio screen has an entry, but the tips must be
   kept true when screens change. They were checked against the code (for example, the home page uses up/down
   buttons, not dragging).
4. **Your site is unaffected:** it already has an owner, so setup is closed whatever happens. No `SETUP_TOKEN` is
   needed or recommended for it.
5. The `opencode` file at the repository root shows as modified. It was not touched.

## 7. Owner actions
- Nothing is required for your site.
- If you hand the app to someone else: tell them to set `SETUP_TOKEN` on the backend (the wizard shows how to make
  one), open `/admin/setup`, and remove the token afterwards.
- Commit when you are happy.

## 8. Next: R12 (polish and launch)
R11 is complete. The last roadmap phase is **R12**:
- Lighthouse and axe on every theme preset in light and dark;
- visual regression screenshots;
- a performance budget;
- a before/after report and your sign-off.

Before launch, the earlier owner actions still stand: deploy and apply the pending migrations (0042 to 0049, all additive) when you decide to, and
check Settings › Site (report 94 §7).
