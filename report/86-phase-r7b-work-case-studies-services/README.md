# 86 — Phase R7 part 2: Work, case studies and Services redesign

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6)
- **Plan:** `report/72-ui-ux-redesign-proposal/06-public-page-designs.md` §4 (Work), §5 (Case study) and §6 (Services);
  roadmap row R7.
- **Builds on:** report 85 (R7 part 1: the shared `.r7-*` hero, chips and contents styles) and report 84 (R3
  components).
- **Database:** no migration, no backend change. No deploy, no commit.

---

## 1. What you get

### Work (`/work`)
- **A hero** with the page title, your portfolio headline, the intro line and **honest numbers** counted from what is
  published, such as "5 case studies · 2 ongoing · 3 client projects · 12 technologies". Zero counts are left out.
- **Filters:**
  - **one row of category chips** (All, Platform…). The row scrolls sideways on a phone; it is no longer one button
    per technology.
  - **a Technology menu** (a normal dropdown, so it works with every keyboard and screen reader).
  - **Grid / List** buttons.
  - The count "3 case studies" is announced when it changes, and **Clear filters** appears once a filter is on.
- **Project cards:**
  - the screenshot sits in a **browser window**, or in a **phone** when the project's operating system names a phone
    platform (Android, iOS, iPadOS);
  - categories, a work-type chip (Independent / Client / Team), the summary, the dates or a green "Ongoing since
    2023" badge, and up to 3 technologies plus "+N";
  - the **whole card is clickable**, and the screenshot lifts a little on hover;
  - on a wide screen, the first card spans two columns when there are more than two projects and no filter is on.
- A project without a published screenshot shows its title on a soft panel instead of "Screenshot withheld".
- **List view** is a compact list with a "Read the case study" link per project.

### Case study (`/work/<slug>`)
- **The hero:**
  - breadcrumbs, categories and the work-type chip, the title and the summary;
  - up to two buttons from your links: the first **demo** or **repository** link is the main button and the other is
    an outline button (for example "Visit live site ↗" and "View code ↗").
  - the cover screenshot overlaps the bottom of the hero in a **device frame**.
- **A facts bar:** Role · Type · Timeline · Platform · Status (Ongoing or Completed). Only the facts you have filled
  in are shown.
- **"On this page"** stays at the side on a wide screen. It lists the sections in reading order: Problem, Solution,
  Architecture, your extra sections, Outcomes, Lessons, then Results, Gallery and Tech stack.
- **Results** are big-number cards: the value, then what it measures, then "Evidence: …". The evidence is printed,
  not hidden in a tooltip.
- **Gallery:** screenshots in a **carousel** (swipe, or the Previous/Next buttons). Each one opens the shared
  **lightbox**, which has "1 of 2", arrow keys, swipe and a caption, and returns focus to the screenshot.
- **Tech stack** as chips; other links (write-ups…) in their own short list.
- **Previous / Next** case study cards, in the order of the Work page.
- **Related work** as cards with frames.
- **A closing band** in your primary colour: "Need something similar? Let's talk." with a gold button, and "Back to all
  case studies".

### Services (`/services`)
- **A hero** with the title, intro, your **availability pill** and a "Discuss your project" button.
- **Service cards, two per row on a wide screen:**
  - category and an icon, the name and the summary;
  - the price in a soft panel when Service prices is on;
  - **deliverables as a ✓ checklist**;
  - **at most 8 technologies, then "+N more"** (the proposal's limit);
  - related case studies with small screenshots, and the testimonials about the service;
  - **"Discuss your project"** opens the contact form with the right enquiry type. Screen readers hear "Discuss your
    project for <service>".
- **How I work** steps as numbered tiles.
- The FAQ follows the steps, as before.

## 2. What was built

| Area | Files |
|---|---|
| Work list | `frontend/components/public/portfolio-grid.tsx` (rewritten: chips, Technology menu, Grid/List, `ProjectCover` with `DeviceFrame`), `portfolio-pages.tsx` (`PortfolioPageContent` hero and numbers) |
| Case study | `frontend/components/public/portfolio-pages.tsx` (`CaseStudyPage`), `case-study-gallery.tsx` (Carousel and Lightbox) |
| Services | `frontend/components/public/services-pages.tsx` |
| Pure helpers (unit tested) | `frontend/lib/portfolio-view.ts`: `frameFor`, `workStats` |
| Styles (tokens only) | `frontend/app/globals.css`: "Work and case studies" and "Services" blocks; the old `.service-block`/`.service-list` rules were removed |
| Fixture | `tests/e2e/fixture-backend.mjs`: two screenshots on the fixture project |

**Fixed along the way:**
- **An R3 regression.** When the old gallery-dialog CSS was removed in R3, the end of one reduced-motion rule went
  with it. The broken rule was dropped by the CSS optimiser, so with "reduce motion" on, buttons still lifted on
  hover. The rule is restored (now also covering the new cards and pager), and a unit test fails on any rule that
  ends in a dangling selector list.
- **Hidden link text.** Chromium adds a space before visually hidden text, so a name like "Read the case study" +
  ": Fixture project" was read as "Read the case study : Fixture project". The hidden parts now read "… about
  <title>" and "… for <service>". The same change applies to "Continue reading about <chapter>" on About and "used in
  N roles" on Experience (part 1).

## 3. Tests

| Suite | Result |
|---|---|
| Backend | Not changed in this part. 314 OK in part 1. |
| Frontend `tsc --noEmit`, `npm run lint`, `npm run lint:colours` | Pass |
| Frontend unit (Vitest) | **285 passed** (282 after part 1; +3) |
| Playwright e2e (production build, fixture backend) | First full run: 211 passed, **1 failed**, 14 skipped. The failure was `services-editor.spec.ts`: it clicked the *first* "Discuss your project" link, which is now the hero button (to `/contact` without a type). The test now uses the service card's own link, and it passes; the 128 tests in the affected specs passed after the fix. The final full run is in report 87 §3 (it covers parts 2 and 3 together). |

New tests:
- `frontend/tests/unit/portfolio-view.test.ts` (2): the phone/browser frame choice ("Bios tool" is not iOS); the
  numbers, singular and plural, with zeros left out.
- `frontend/tests/unit/brand/contrast.test.ts`: no dangling selector lists (the regression above).
- `frontend/tests/e2e/specs/page-redesign-r7b.spec.ts` (6):
  - Work: the chips with `aria-pressed`, the count, Clear filters, the Technology menu, the List view;
  - the card frame, the placeholder and the whole-card link;
  - case study: facts, "On this page" order and anchors, Results with evidence, the repository button;
  - the screenshot lightbox ("1 of 2", arrow key, Escape, focus return);
  - the closing band;
  - Services: the checklist, the enquiry link and 5 steps.

## 4. Decisions
1. **No "Live / Archived" status and no "Team size".** The proposal's facts bar lists them, but projects have no such
   fields. Status is derived: **Ongoing** when the project is marked ongoing, **Completed** when it has an end date,
   otherwise not shown. Adding real fields belongs with the case-study editor (R9).
2. **The Technology menu is a native dropdown, not a searchable list.** It is reliable with keyboards, screen readers
   and phones. With dozens of technologies, a searchable menu (the command palette from R3) is a small follow-up.
3. **Services has no closing band of its own.** Its only wording would have repeated "Discuss your project", and the
   site footer already has the call-to-action band from R4.
4. **The case-study closing band keeps its fixed wording** ("Need something similar? Let's talk."), as before R7. It
   is not yet in Site text; it can be added there together with the other case-study words in a later part.

## 5. Screenshots (`assets/`)
From the e2e fixture: `work-…`, `work-fixture-project-…` and `services-…`, each at desktop and mobile, light and
dark, plus print. The fixture project has no cover, so the case-study hero shows no device frame in these captures;
the Work card shows the "no screenshot" panel in a browser frame.

## 6. Warnings
1. **Visible change** (intended): Work, case studies and Services look different.
2. **Check with your real content:** a project with a long title, many technologies, a mobile app (set its operating
   system to "Android" or "iOS" in the Studio to get the phone frame) and the screenshot gallery.
3. Some older `.portfolio-*` styles are still used by Insights, the album pages and Services helpers. They will be
   removed once those pages are redesigned (part 3).
4. Nothing committed.

## 7. Owner actions
- Look at `/work`, one case study and `/services` (light, dark, phone).
- For a mobile app project, fill in **Operating system** (for example "Android, iOS") to show it in a phone frame.
- Commit decision.

## 8. Next
R7 part 3: Insights and articles (featured card, category chips, auto-generated covers, share buttons, author card),
Initiatives ("Impact"), Gallery (album chips, masonry) and Contact (channel cards, enquiry-type chips).
