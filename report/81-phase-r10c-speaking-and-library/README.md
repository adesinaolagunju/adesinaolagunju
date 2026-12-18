# 81 — Phase R10 (part 3): Speaking page and Library

- **Date:** 18 December 2026
- **Status:** COMPLETED WITH WARNINGS (one pre-existing, development-only display issue; §4)
- **Plan:** `report/72-ui-ux-redesign-proposal/10-new-content-types-and-fields.md` §2 (P2: SpeakingTopic, Book, Quote); owner decision 4 (new sections hidden until switched on)
- **Database:** migration `0048_speaking_topics_books_quotes` (additive: three new tables, two new switches) applied to the development database. No deploy, no commit.

---

## 1. What you can do now

### Studio ▸ Content ▸ Speaking
One tab, **Topics**: an ordered list (add, move up/down, edit, delete, "Show on the site").

| Field | Notes |
|---|---|
| Topic | required |
| Summary | optional, what the audience takes away |
| Formats | tick any of Keynote, Talk, Workshop, Panel, Podcast, Training (always shown in that order) |
| Audience, Length | optional ("Educators, junior developers", "30–45 minutes") |

Your **past talks** are not entered again: they are the published entries under Initiatives ▸ Speaking, newest first, with
date, place, link, photo and video (the video loads only after the visitor agrees, as elsewhere).

### Studio ▸ Content ▸ Library
Two tabs:
- **Books:** title, author, shelf (Reading now, Read, Want to read), "why it matters", cover image (it must be a public
  image in Media; otherwise a plain card is shown), link.
- **Quotes:** the quote, who said it, source. Quotes are real text, so everyone (and search engines) can read them.

### The public pages (switch on in Studio ▸ Site ▸ Features)
| Switch | Page | When on | When off |
|---|---|---|---|
| **Speaking page** | `/speaking`: intro, an **Invite me to speak** button (opens Contact with "Teaching or speaking" chosen), topic cards with formats, length and audience, then past talks | Listed in the footer menu and the sitemap | `/speaking` takes visitors to the Speaking section of Initiatives, as it has done since Phase 5b |
| **Library page** | `/library`: books grouped by shelf (Reading now, Read, Want to read) with covers (or a plain card), then "Words I return to" | Listed in the footer menu and the sitemap | "Page not found" (`noindex`) |

Each Studio screen says when its page is switched off and links to Features.

### Site text
New editable wording: the Speaking title, intro, "Topics", "Past talks", the button's label and link; the Library title,
intro and quotes heading.

**Your site now:** nothing changes until you switch a page on. Home and Services: **0 changed pixels** against report 80
(apart from the Next.js development button, which appears in report 80's captures only). `/speaking` still leads to
Initiatives ▸ Speaking; `/library` is "Page not found".

## 2. What was built

| Area | Files |
|---|---|
| Models `SpeakingTopic`, `Book`, `Quote` (shared ordered-item base); switches `speaking_page`, `library` | `backend/core/models.py`, `features.py`, migration `0048` |
| Studio CRUD through the editorial admin (`/admin/editorial/speaking-topics`, `books`, `quotes`): validated, revision-checked, audited; book covers recorded as media usage | `backend/core/influences_views.py` |
| Public `GET /api/v1/public/speaking/<slug>` and `/library/<slug>` (404 when switched off); `speaking`/`library` in the site navigation only when on; footer menu entries; site-text keys; analytics accepts `/library` | `features_views.py`, `urls.py`, `content_views.py`, `chrome.py`, `site_text.py`, `analytics.py`, `serializers.py` |
| Parsing and fetchers | `frontend/lib/speaking-library.ts`, `lib/public-speaking-library.ts`, `lib/public-site.ts`, `lib/site-chrome.ts`, `lib/site-copy.ts` |
| Public UI | `components/public/speaking-library-pages.tsx`, `app/(public)/speaking/page.tsx`, `app/(public)/library/page.tsx`, CSS (tokens only) |
| Studio | `components/admin/speaking/speaking-library-pages.tsx` (built on the generic list editor from part 2, now with checkbox and image fields), routes `/admin/speaking` and `/admin/library`, sidebar, allowlist, Features links |
| The old `/speaking` redirect | removed from `frontend/next.config.ts`; the page now redirects itself while switched off (§4) |

## 3. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18) | **309 tests OK** (+3) |
| `makemigrations --check`, `gen:api` | Pass |
| Frontend `tsc`, `npm run lint` | Pass, 0 warnings |
| Frontend unit | **257 passed** (+4) |
| Playwright e2e (production build, fixture backend) | **183 passed, 0 failed**, 10 skipped (+2 new tests) |

New:
- `backend/tests/test_speaking_library_r10c.py`:
  - topic validation (title required, only known formats, no repeats, stable order);
  - Speaking is 404 until switched on, then lists published topics and talks (drafts hidden) and joins the navigation;
  - Library: required fields, shelf and link validation; books by shelf and quotes, drafts hidden, the same switch rule;
    a private cover image is never exposed (the book shows a plain card instead).
- `frontend/tests/unit/brand/speaking-library-r10c.test.tsx`:
  - parsing drops unsafe links, bad dates and unapproved videos; an unknown shelf becomes Read;
  - the footer menu shows the pages only when on;
  - wording, Studio routes.
- `frontend/tests/e2e/specs/speaking-library-r10c.spec.ts`:
  - Speaking: a visitor is taken to Initiatives ▸ Speaking while off; adding a topic with formats in the Studio; once on,
    topic cards, a past talk ("March 2025"), the invitation link and the footer entry; off again hides the topic;
  - Library: two books on two shelves and a quote, hidden until on, then grouped headings and the quote as a figure.
- Updated: `about-experience-services.spec.ts` (`/speaking` checked separately from the Phase 5b redirects),
  `helpers/studio.ts` (`expectSpeakingRedirect`), `test_features_r10.py`, `test_site_chrome.py`, the sidebar list in
  `studio-foundation.spec.ts`, `features-r10.test.tsx`, and the e2e fixture (including the stable format order).

## 4. Notes and warnings

- **Found and fixed: `/speaking` could never show the new page.** Since Phase 5b, `next.config.ts` permanently
  redirected `/speaking` to `/initiatives#speaking`, and Next.js applies those redirects before any page. That rule is
  removed. While the Speaking page is off, the page itself now sends visitors to the same place (a 307 temporary redirect
  on your dev site; the destination is unchanged, so old links keep working). The first e2e run caught this.
  - **After deploy:** browsers that visited `/speaking` on the live site may have stored the old *permanent* redirect and
    keep going to Initiatives after you switch the page on, until their cache is cleared. New visitors and search engines
    pick up the change. If speaking matters to you, link to `/speaking` from your profiles once it is on.
  - Report 70 (Phase 5b) still lists `/speaking` among the permanent redirects; it is a historical record and was not edited.
- **Warning (pre-existing, development only): switched-off pages are blank on the dev server.** On `npx next dev`,
  `/library`, `/now` and `/links` while switched off show an empty white page instead of "Page not found" (the server
  sends the page correctly; the dev client does not draw it). The production build shows the proper not-found page, and
  the e2e tests that check it pass. So visitors are not affected; it only matters when you check a switched-off page
  locally. To be looked at with the soft-404 item in R12.
- **Fixed from the screenshots:** section headings sat almost on top of their cards because the page's list styles
  reset the margin that should separate them. The lists now keep the 2 rem gap.
- **Fixed in the e2e fixture:** it kept topic formats in the order they were ticked; the backend stores them in a fixed
  order. The fixture now does the same.
- **Not done:** no "Speaking" or "Library" block on the home page (could come with R7); books are not linked to a shop
  or reading service automatically; the speaking page has no downloadable speaker kit (the Press kit page from R6 can hold one).

## 5. Screenshots

`assets/after/`:
- Your site, unchanged: `home-desktop.png`, `services-desktop.png`; `speaking-off-leads-to-initiatives-desktop.png`
  (`/speaking` while off).
- `library-off-not-found-desktop.png`: `/library` while off **on the dev server**, the blank page described in §4.
- From the e2e fixture with sample data:
  - `sample-studio-speaking.png`, `sample-studio-speaking-dialog.png`, `sample-studio-library.png`;
  - `sample-public-speaking.png`, `sample-public-speaking-mobile.png`;
  - `sample-public-library.png`, `sample-public-library-mobile.png`.

## 6. Owner actions (optional)

1. **Speaking:** three to five topics you would accept an invitation for, with the formats you offer. Check that your
   past talks are published under Initiatives ▸ Speaking (a date and place each), then switch on **Speaking page**.
2. **Library:** the book you are reading now, five to ten that shaped you (a one-line note each says more than a cover),
   and a few quotes. Then switch on **Library page**.
3. **At deploy time:** production needs migrations 0042–0048 (all additive).

## 7. Next

R10 is complete. Options: R3 (design system), R7 (page redesigns, including awards and languages in the résumé PDF),
R8/R9 (Studio), R11, or R12 (including the soft-404 and dev blank-page items).
