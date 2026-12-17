# 75 — Phase R4: header, footer and navigation builder

- **Date:** 16 December 2026
- **Status:** COMPLETED WITH WARNINGS (all R4 work done and verified; the 4 pre-existing Playwright failures from report 73 §5 remain)
- **Plan:** `report/72-ui-ux-redesign-proposal/05-public-site-structure-navigation-header-footer.md`, `09-…` §2, and the owner decisions in `15-implementation-roadmap.md` (keep current labels and URLs; labels renamable in the Studio)
- **Database:** migration `0043_site_chrome` (one new table, additive) applied to the development database. No deploy, no commit.

---

## 1. What changed for visitors

**Header** (every page):
- A **monogram tile** (your initials, gold on navy, following the theme) next to your name.
- The same six links as before by default (About, Work, Services, Insights, Gallery, Contact). The current page is underlined in the accent colour.
- **More ▾** menu for any pages you move there.
- **Search** is an icon button with a "⌘K" hint, and **Ctrl+K / ⌘K opens search** from anywhere.
- The light/dark switch (from R1).
- Optional: a coloured **header button** (for example "Let's talk") and an **availability pill** ("● Available for new projects"; wide screens).
- A soft glass effect behind the sticky header.
- **Mobile:** an icon Menu button. The full-screen menu now has a visible **Close (✕)** button, the links in a larger type, the header button, availability, and your **social icons**.

**Footer:**
- The brand column: monogram, name, tagline (your headline unless you set one), optional availability and **local time** ("Local time 22:33 GMT+1", updated in the browser), and the social icons.
- **Explore** (Home plus every menu page in two columns) and **Resources** (Résumé PDF when public, RSS, Privacy).
- A bottom bar with © year, an optional note ("Built in Africa"), and **Back to top**.
- Optional **call-to-action band** above the footer ("Let's build something meaningful together." + button). It is not shown on the page it points at, or on /contact.

**Default state on your site now:** the menu, header button (off), availability (off), band (off) and local time (off) match the launch. What you see by default is the new look (monogram, icon buttons, footer columns, Back to top). The **all-options** screenshots (§4) show what you can switch on.

## 2. Studio ▸ Site ▸ Header & footer (new)

- **Menu:** every page with its address (shown, never changed), a **Name in the menu** field (empty = default name), and **Show in**: Header, More menu, Footer only, or Hidden. Reorder with ↑ ↓. Pages with no published content are marked "No published content: not shown". **Add a link** creates a custom link (any https address, a path on your site, mailto: or tel:) with "Open in a new tab". The header fits up to 7 links; more is refused with a clear message.
- **Header:** button on/off, text, link; availability status (Available / Limited / Fully booked / Not taking new work / Don't show) plus optional wording.
- **Footer:** tagline, call-to-action band (title, button text, link), note after the copyright, local time and time zone (about 30 common zones; any valid IANA zone is accepted), Back to top.
- Save is checked against the revision (two windows can't overwrite each other), audited, and refreshes every public page.

## 3. What was built

| Area | Files |
|---|---|
| Rules: defaults (the launch menu), validation (pages, locations, labels ≤ 40, max 7 in the header, max 30 items, safe links only: `/path`, http(s) without credentials, `mailto:`, `tel:`; time zones from the IANA list), and resolution for visitors (unpublished pages dropped, label falls back to the page name) | `backend/core/chrome.py` |
| Model `SiteChrome` (menu as validated JSON, settings, revision) | `backend/core/models.py`, migration `0043_site_chrome` |
| Studio API `GET/POST /api/v1/admin/site-chrome` (superuser, revision, audit); the public site payload gains a `chrome` block | `backend/core/chrome_views.py`, `content_views.py`, `serializers.py`, `urls.py` |
| Frontend parsing (every link re-checked; older cached data without `chrome` rebuilds the launch layout) | `frontend/lib/site-chrome.ts`, `lib/public-site.ts` |
| Header, More menu, mobile sheet with Close button, footer, CTA band, local time, ⌘K | `components/public/shell.tsx`, `navigation.tsx`, `chrome-parts.tsx`, `search-launcher.tsx`, `app/globals.css` |
| Studio screen and wiring | `components/admin/site/site-chrome-page.tsx`, `app/(admin)/admin/(studio)/header-footer/page.tsx`, `studio-shell.tsx`, `lib/studio-allowlist.ts`, `app/api/studio/[resource]/route.ts`, `lib/public-revalidation.ts` |

Accessibility points fixed along the way:
- The icon-only search button is named "Search" at every width. An `aria-label` that differed from the visible "Search ⌘K" failed axe's *label-content-name-mismatch* rule; it now uses screen-reader text.
- The mobile sheet has a real close button.
- The header's blur moved to a pseudo-element, so it can never become the containing block of the fixed menu sheet.

## 4. Screenshots

`assets/before/`: home and about (desktop and mobile) from the start of the day, plus `footer-desktop-r2.png` (after R2, before R4).
`assets/after/`:
- Your real site, default settings: `header-desktop.png`, `header-tablet.png` (1100 px), `header-mobile.png`, `footer-desktop.png`, `footer-tablet.png`, `footer-mobile.png`, `mobile-menu-open.png`, `home-desktop.png`.
- E2E fixture with **every option on** (Gallery, Experience and Initiatives in More; Contact footer-only; header button; availability; band; local time; note): `all-options-header-more-open.png`, `all-options-cta-band.png`, `all-options-footer.png`, `studio-header-footer.png`.

## 5. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18.7) | **285 tests OK** (276 after R2; +9) |
| `makemigrations --check`, `spectacular --validate` / `gen:api` | Pass; schema regenerated |
| Frontend `tsc`, `npm run lint` | Pass, 0 warnings |
| Frontend unit (Vitest) | **234 passed** (228 after R2; +6) |
| Playwright e2e (production build, fixture backend, scratchpad copy) | **165 passed, 10 skipped, 4 failed.** The same 4 pre-existing Studio failures (report 73 §5). Every axe accessibility page passes at desktop and mobile. |

New and changed tests:
- `backend/tests/test_site_chrome.py`: the launch menu as default; labels, More, hidden, custom links; unpublished pages stay hidden even in the header; unsafe links refused (`javascript:`, `//host`, `data:`, credentials); duplicate pages, unknown pages, unknown fields, more than 7 header links; bad time zone, status, lengths and types; superuser-only; revision conflict; audit; the public payload.
- `frontend/tests/unit/brand/site-chrome.test.ts`: link safety; the launch fallback for older data; parsing and dropping of bad entries.
- `frontend/tests/unit/navigation.test.tsx`: More menu (opens, external new-tab link named, Escape closes and returns focus), sheet extras, the Close menu button.
- `frontend/tests/e2e/specs/header-footer.spec.ts`: monogram, icon search and Ctrl+K, footer groups and Back to top; the Studio round trip (rename Work → Portfolio, Gallery → More, header button, availability, band shown on /about and hidden on /contact, unsafe custom link refused, defaults restored); the mobile sheet with social icons and the search name.
- Updated: `studio-foundation.spec.ts` (sidebar adds "Header & footer"), `test_ci_permissions.py` (67 admin write endpoints), `tests/unit/brand/contrast.test.ts` (the monogram is allowed gold-on-navy text).

## 6. Warnings

1. **4 pre-existing e2e failures** (dashboard-attention, insights-editor, llms, work-editor) remain from the uncommitted Studio work that predates this session. Recommended next small task: fix those tests or components before R8.
2. **Not verified in your real Studio** (no sign-in used). The screen is covered by the fixture e2e and the API by backend tests. Please open **Site ▸ Header & footer** once.
3. Local time shows the browser's short zone name ("GMT+1" for Lagos in British English).
4. The menu labels are English defaults; full "Site text" editing for every public word is R6.

## 7. Owner actions (optional)

- In **Site ▸ Header & footer**: turn on the header button ("Let's talk" → /contact), set availability, and try moving Experience and Initiatives into the **More** menu so the header has room.
- In **Profile ▸ Social profiles**: tick "Home page hero" on 3–4 links.

## 8. Next

Per the roadmap: R3 (design system v2 with Radix + shadcn-style components) and R5 (home page builder). Feature toggles for the new sections (Testimonials, Services pricing, /links) start with R10's content types. They were not part of R0–R4.
