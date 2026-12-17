# 80 — Phase R10 (part 2): Stats band, "How I work" steps, FAQ, Awards, Languages

- **Date:** 17 December 2026
- **Status:** COMPLETED
- **Plan:** `report/72-ui-ux-redesign-proposal/10-new-content-types-and-fields.md` §2 (P1: Stat, FAQ, ProcessStep; P2: Award, Language); owner decision 4 (new sections hidden until switched on)
- **Database:** migration `0047_stats_steps_faq_awards_languages` (additive: five new tables, three new switches) applied to the development database. No deploy, no commit.

---

## 1. What you can do now

### Studio ▸ Content ▸ More content
One screen with five tabs. Each is an ordered list:
- **Add** opens a short form.
- **Move up/down** sets the order.
- **Edit** a row to change it or delete it.
- **Show on the site** lets you keep an item without showing it.

| Tab | Fields | Shown on | Hidden until |
|---|---|---|---|
| **Stats** | number, suffix (+, %, k), what it counts, private source note | Home page band "In numbers" (new block) | You turn on the **Stats band** block in Home page (off in "Original"; on in the other three presets) |
| **How I work** | step, optional description | Services, "How I work" | Nothing: the five current default steps show until you publish your own |
| **FAQ** | question, answer (blank line = new paragraph), which page (Services, Contact or both) | Services and/or Contact, as an accessible open/close list | **FAQ** is switched on in Features |
| **Awards** | award, given by, year, description, link | Experience, "Awards and honours", plus a link in the page's contents | **Awards** is switched on |
| **Languages** | language, level (native … basic) | Experience, "Languages", plus a contents link | **Languages** is switched on |

Each tab says when its content is hidden and links to where you switch it on. The stats source note is private: it never leaves the Studio.

### Site text
Four new headings you can rename:
- "Frequently asked questions" (on Services and on Contact);
- "Awards and honours";
- "Languages".

**Your site now:** nothing is shown yet. Home and Services: **0 changed pixels** against report 79. Contact and Experience have no new sections, because there is no content yet.

## 2. What was built

| Area | Files |
|---|---|
| Models `Stat`, `ProcessStep`, `FaqItem`, `Award`, `Language` (shared base: profile, position, publication); switches `faq`, `awards`, `languages` | `backend/core/models.py`, `features.py`, migration `0047` |
| Studio CRUD through the existing editorial admin (`/admin/editorial/stats`, `process-steps`, `faqs`, `awards`, `languages`): validated, revision-checked, audited | `backend/core/influences_views.py` |
| Public `GET /api/v1/public/extras` (steps always; FAQ, awards, languages only when switched on); home `stats` block and data; Studio "has content" | `backend/core/features_views.py`, `urls.py`, `home_layout.py`, `home_views.py`, `home_layout_views.py` |
| Parsing and fetchers | `frontend/lib/extras.ts`, `lib/public-extras.ts`, `lib/public-home.ts`, `lib/public-site.ts`, `lib/site-copy.ts` |
| Public UI | `components/public/faq.tsx`, `homepage.tsx` (stats band), `services-pages.tsx`, `career-pages.tsx`, `app/(public)/contact/page.tsx`, CSS (tokens only, reduced motion respected) |
| Studio | `components/admin/more/simple-list-editor.tsx` (one generic ordered-list editor), `more-content-page.tsx`, route `/admin/more`, sidebar, allowlist, Features links, Home page labels |

## 3. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18) | **306 tests OK** (+4) |
| `makemigrations --check`, `gen:api` | Pass |
| Frontend `tsc`, `npm run lint` | Pass, 0 warnings |
| Frontend unit | **253 passed** (+5) |
| Playwright e2e (production build, fixture backend) | **181 passed, 0 failed**, 10 skipped |

New:
- `backend/tests/test_extras_r10b.py`:
  - required fields, scope, level, year and link validation, the audit entry, Studio access only;
  - steps public and ordered, with drafts hidden;
  - FAQ, awards and languages only with their switch;
  - the stats band follows its block and limit, the source note is never public, and the Studio shows "has content".
- `frontend/tests/unit/brand/extras-r10b.test.tsx`:
  - parsing drops bad entries and unsafe links;
  - FAQ per page; the default steps;
  - the FAQ opens on click and keeps paragraphs;
  - the stats band and its limit;
  - proxy and cache rules.
- `frontend/tests/e2e/specs/extras-r10b.spec.ts`:
  - stats: required fields, adding, reordering, hidden until the block is on, then shown (note never shown);
  - steps: the defaults are replaced by the owner's;
  - FAQ: a contact question is hidden until switched on, then opens on Contact and is absent from Services;
  - awards and languages: a bad year is refused; once switched on they show on Experience with contents links.
- Updated: `test_features_r10.py` (six switches), the sidebar list in `studio-foundation.spec.ts`, and the e2e fixture.

## 4. Notes

- **One generic list editor** serves all five types, driven by a field description per type. Adding a similar list later (for example Partners or Speaking topics) is mostly configuration.
- **Usability fix found by the tests:** the FAQ's page selector was first labelled "Show on", next to the "Show on the site" switch. It is now "Which page".
- **Screenshots:** the first capture lost items because my capture script sent several Studio writes at once. Each write fetches a new security (CSRF) token and they overwrote each other. The Studio's own client already sends writes one at a time for this reason (R1+R2), so owners are not affected. The script now writes one at a time.
- **Not done:**
  - no FAQ structured data (Google now shows FAQ results only for government and health sites);
  - awards and languages are not yet in the résumé PDF (planned with the R7 résumé redesign).

## 5. Screenshots

`assets/after/`:
- `home-desktop.png`, `services-desktop.png`, `contact-desktop.png`, `experience-desktop.png`: your site, unchanged.
- From the e2e fixture with sample data:
  - `sample-studio-more-stats.png`, `sample-studio-more-faq-dialog.png`;
  - `sample-public-home-stats.png`, `sample-public-home-stats-mobile.png`;
  - `sample-public-services-steps-faq.png`, `sample-public-contact-faq.png`, `sample-public-experience-awards-languages.png`.

## 6. Owner actions (optional)

1. **Stats:** three or four numbers you can back up (students taught, products shipped, years building software). Write the source in the private note, then turn on the **Stats band** block in Home page.
2. **How I work:** replace the default steps with your real process, each with one line.
3. **FAQ:** the 4–6 questions clients ask most, then switch on **FAQ**.
4. **Awards** and **Languages** (for example Yoruba: native, English: fluent), then switch them on.

## 7. Next

R10 part 3 (Speaking topics and page, Library: books and quotes) or R3 (design system).
