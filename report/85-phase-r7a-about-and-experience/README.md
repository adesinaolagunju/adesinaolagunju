# 85 — Phase R7 part 1: About and Experience (résumé) redesign

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6)
- **Plan:** `report/72-ui-ux-redesign-proposal/06-public-page-designs.md` §2 (About) and §3 (Résumé); roadmap row R7. R7
  is large, so it is split into parts, as R10 was. This part covers About and Experience. Work, case studies and
  Services come next; then Insights and articles, Initiatives, Gallery and Contact.
- **Builds on:** report 84 (R3 components and tokens).
- **Database:** no migration. No deploy, no commit.

---

## 1. What you get

### Experience (`/experience`)
- **A hero** with your name, headline, availability pill and location (from Header & footer and Contact & display),
  plus three buttons: **Download résumé (PDF)**, **Print** and **Copy link**. Copy link says "Link copied." to
  screen readers.
- **A contents bar that stays visible.** It is one row of links under the header (Experience, Education, Skills,
  Credentials, Awards, Languages) and scrolls sideways on a phone.
- **Experience as a timeline of cards.** Each card shows the organisation's initials, the role, dates, an
  employment-type chip, "Current", the location, the summary, highlights as bullets, and the skills used as chips
  (at most 8, then "+N more").
  - **Several roles in a row at the same organisation share one heading**, with "2 roles · 2020 – Present", like a
    professional network profile.
  - A confidential role is never grouped and still shows "Details withheld".
- **Education** uses the same card style.
- **Skills:** one card per group. A skill used in your roles shows "**3 roles**", counted from your published
  roles (no made-up percentage bars). Skills marked **Featured** in the Studio get a star and bold text.
- **Credentials:** a compact filter row and certificate cards with a green **✓ Verified** badge. The certificate
  title is now a level-3 heading, so the heading order is correct.
- **Awards** appear as cards with an icon, **languages** as tiles.
- **Print** (or "Save as PDF" in the browser) gives a black-on-white, one-column résumé. It has no menu, footer,
  buttons or filters, and shows the page address at the top.
- **The résumé PDF** (`/resume.pdf`) now lists **Awards** and **Languages**, as report 80 promised. They appear
  only when those sections are switched on in Studio ▸ Site ▸ Features, and drafts are never included.

### About (`/about`)
- **A hero** with your name, headline and bio. Beside it are your portrait and an **"At a glance"** card, built only
  from what you have published:
  - **Based in:** your location;
  - **Now:** your current role;
  - **Studied:** your latest qualification;
  - **Languages:** when that section is on.
- **Story:** every chapter is a card marked "Chapter 1", "Chapter 2"… A long chapter shows its first two
  paragraphs, then a **Continue reading** button for the rest. This works without JavaScript.
- **Timeline:** each milestone's date sits in a bubble on a vertical line, with the milestone in a card beside it.
- **Philosophy:**
  - **Mission and Vision** appear as two statement cards in your primary colour.
  - **Values** written as one list ("Truth · Courage · Service", or one per line) become **separate tiles**. A
    normal sentence stays a paragraph.
- **Pillars** are numbered cards (01, 02, 03).
- **Influences** are cards with initials, a link to the person (when you added one) and a **book chip** that links
  to the book.
- **On a phone, the contents now show** as a sticky row of links. Before, the mobile contents list sat inside a
  column that was hidden on small screens, so phone visitors had no contents list at all.

### New editable wording (Studio ▸ Site ▸ Site text)
- **About:** "At a glance", "Story", "Timeline", "Philosophy", "Pillars", "Influences" and "Continue reading".
- **Experience:** "Print" and "Copy link".
- The defaults are the words the pages used before.

## 2. What was built

| Area | Files |
|---|---|
| Experience page | `frontend/components/public/career-pages.tsx` (`ExperiencePage`, `RoleCard`, `RoleGroupItem`, `EducationCard`, `SkillBoard`), `page-actions.tsx` (Print, Copy link), `availability-pill.tsx` (moved out of `shell.tsx` to share it) |
| About page | `frontend/components/public/about-page.tsx`, `about-contents.tsx` (mobile row) |
| Certificates | `frontend/components/public/certificate-gallery.tsx` (h3 titles, Verified badge, print rules) |
| Pure helpers (unit tested) | `frontend/lib/profile-pages.ts`: `groupRoles`, `skillUse`, `initialsOf`, `paragraphsOf`, `valueItems` |
| Styles (tokens only) | `frontend/app/globals.css`: the "Phase R7" block (`.r7-*` hero, contents bar, chips, timeline, print) and the About block; the old About timeline and definition-list rules were removed |
| Résumé PDF | `backend/core/career_views.py` (`pdf_from_career(data, extras)`; the view passes `public_extras(profile)`) |
| Site text | `backend/core/site_text.py`, `frontend/lib/site-copy.ts` (9 keys) |
| Fixture | `frontend/tests/e2e/fixture-backend.mjs`: a current second role at the same organisation, with skills and highlights, and one skill group (featured, used, unused) |

The Studio preview (`/admin/preview/…`) still uses the older career layout (`CareerPageContent`). It moves with the
Studio editors in R9.

## 3. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18.7) | **314 tests OK** (313 before; +1) |
| `makemigrations --check` | No changes |
| `gen:api:check` | Up to date |
| Frontend `tsc --noEmit`, `npm run lint`, `npm run lint:colours` | Pass |
| Frontend unit (Vitest) | **282 passed** (277 before; +5) |
| Playwright e2e (production build, fixture backend) | **206 passed, 0 failed, 14 skipped** (199 before; +7). The 4 extra skips are the scratch-only capture specs. |

New tests:
- `backend/tests/test_extras_r10b.py::test_resume_pdf_lists_awards_and_languages_only_when_switched_on`: the PDF has
  no awards or languages while they are off; when on it has "Awards", "Best teacher", "AiCE, 2025", "Languages" and
  "Yoruba (Native)"; a draft award never appears.
- `frontend/tests/unit/profile-pages.test.ts` (5): grouping (consecutive only, never redacted roles), skill counts,
  initials (including Yoruba diacritics), paragraphs, value tiles vs sentences.
- `frontend/tests/e2e/specs/page-redesign-r7.spec.ts` (7):
  - grouped roles with h3/h4 headings and "2 roles · 2020 – Present", badges and skill chips; the confidential role;
  - skill counts and the featured mark;
  - Download/Print/Copy link with the clipboard and the announcement;
  - the sticky contents bar;
  - print media hiding the frame, actions and filters;
  - About quick facts and chapter numbering;
  - the mobile contents row.
- The existing axe checks (light, desktop and mobile; dark through the R3 spec) cover the new pages. One finding was
  fixed during the work: the influence initials were 4.37:1 and now use the heading colour.
- `tests/unit/brand/contrast.test.ts`: `.about-statement .about-kind` was added to the allowed highlight-on-primary
  selectors.

## 4. Decisions

1. **No new database fields in this part.** The proposal also mentions chapter year ranges, pull quotes, value icons,
   influence portraits, organisation logos and "Open to: remote / hybrid". Each needs a field and a Studio control. I
   used what is already published (initials instead of logos, numbered chapters, value tiles split from the stored
   text) and left the fields for the Studio editors (R9) or a small follow-up, so the Studio and the site stay in
   step.
2. **Grouping is by consecutive roles only.** Roles are listed newest first. Grouping only neighbours keeps that order
   true; a return to an earlier employer after another job appears as a separate entry.
3. **Skill counts are "used in N roles",** counted from the skills you attach to roles. No percentages or levels.
4. **The page headings "Experience", "Education", "Skills" and "Credentials" stay fixed** (as before), because the
   section addresses `#experience`, `#education` and so on are linked from old URLs (`/education` →
   `/experience#education`).

## 5. Screenshots (`assets/`)
From the e2e fixture: `about-desktop-light`, `about-desktop-dark`, `about-mobile-light`, `about-mobile-dark`,
`experience-…` (the same four) and `experience-print`, `about-print`. Not captured from your real site: the dev servers
were not running.

## 6. Warnings
1. **This is a visible change** (intended; R7 is "the whole public site in the new look"). About and Experience look
   different from report 84's pixel-stable captures.
2. **Not seen with your real content.** Look at `/about` and `/experience` on your site. On About, check that the
   values became tiles as you expect. If one value is a long sentence, it stays a paragraph (rule: two or more items,
   each up to 60 characters).
3. The colour guard is still not a separate CI step (owner decision in report 84); it runs in the unit suite.
4. Nothing committed (R3, report 83 and this part are all uncommitted).

## 7. Owner actions
- Look at About and Experience (light, dark, phone, and Print).
- Optional: mark your key skills as **Featured** (Studio ▸ Experience ▸ Skills) to make them stand out.
- Commit decision for R3 and R7 part 1.

## 8. Next
R7 part 2: Work (one row of category chips, a technology menu, project cards in device frames) and case studies
(facts bar, results as big numbers, screenshot carousel and lightbox, next/previous); Services (cards with
deliverables as a checklist, process, FAQ).
