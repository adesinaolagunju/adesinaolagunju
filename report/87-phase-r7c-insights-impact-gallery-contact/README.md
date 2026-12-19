# 87 — Phase R7 part 3: Insights, articles, Initiatives, Gallery and Contact redesign (R7 complete)

- **Date:** 19 December 2026
- **Status:** COMPLETED WITH WARNINGS (§6)
- **Plan:** `report/72-ui-ux-redesign-proposal/06-public-page-designs.md` §7 (Insights), §8 (Article), §9 (Impact),
  §11 (Gallery) and §13 (Contact); roadmap row R7. With reports 85 and 86, **every page in the R7 row now has the
  new look.**
- **Database:** no migration, no backend change. No deploy, no commit.

---

## 1. What you get

### Insights (`/insights`, and the topic and tag pages)
- **A hero** with the title and the article count.
- **A search field** with a search icon.
- **One row of topic chips** (All, Essays…). **Tags move under "More filters"**, which shows "More filters (1)"
  when a tag is selected.
- **A featured card**: the newest article marked Featured in the Studio (or else the newest article) leads the list
  as a large card. It appears only when nothing is filtered and there are at least two articles.
- **A card grid** (3 / 2 / 1 columns). Each card has the cover, the topic, the title (the whole card is clickable),
  the subtitle or excerpt, and "12 March 2026 · 8 min read".
  - **An article without a cover gets a generated one**: its topic and title on your theme's colours, like the share
    images, so the grid never has holes.
- "Browse by topic" links to each topic page at the bottom.
- Topic and tag pages use the same cards.

### Article (`/insights/<slug>`)
- **The header:** the topic as a chip, your **avatar** (portrait, or initials) next to "By <name>" with the date,
  reading time and "Updated" date.
- **Sharing:** Copy link, the phone's Share button (where the browser has one), and **X, LinkedIn, WhatsApp and
  Facebook** buttons. These are plain links to each network's share page, with no third-party scripts, so nothing
  loads until a reader clicks one.
- **The author card** shows your portrait, name and headline, **your social icons** (the ones placed in "hero" in
  Contact & social) and "More about me".
- **Related articles** use the new cards.
- The reading progress bar, the table of contents, code highlighting, references and tags are unchanged.

### Initiatives (`/initiatives`)
- **A hero** with numbers per group (for example "3 initiatives · 5 teaching") and a sticky contents bar.
- **Cards** with the image, a coloured **stage badge** (Active = green, Experiment = amber, Future = grey, always with
  the word), the title, description, the **metric as a big number**, the facts (Launched, When, Duration, Where,
  Outlet), areas and certificates as chips, the video, and a **Visit ↗** button plus "View attachment".
- Empty groups are still never shown.

### Gallery (`/gallery`)
- **A hero**, then **album cards** (cover, name, photo count) under an "Albums" heading.
- **Album chips** (All photos, then one chip per album) replace the album dropdown. The **Year** menu appears only
  when photos span more than one year, and the photo count is announced when it changes.
- Masonry tiles have rounded corners and zoom slightly on hover. The R3 lightbox is unchanged.

### Contact (`/contact`)
- **A hero** with your title and intro, the **availability pill**, "Based in …" and your **local time**.
- **The form sits in a card.** On a wide screen, Name and Email share a row. **The channel cards** (email, WhatsApp,
  social) sit beside the form and stay in view while scrolling.
- The FAQ follows the form, as before.

## 2. What was built

| Area | Files |
|---|---|
| Insights | `app/(public)/insights/page.tsx`, `components/public/insights-browser.tsx`, `insights-card.tsx` (card, generated cover, `featured` and `heading` options), `topic-pages.tsx` |
| Article | `components/public/article-pages.tsx` (topic chip, byline avatar, `ShareLinks`, author card with social icons, related cards) |
| Initiatives | `components/public/professional-pages.tsx` |
| Gallery | `app/(public)/gallery/page.tsx`, `components/public/gallery-grid.tsx` (album chips) |
| Contact | `app/(public)/contact/page.tsx` |
| Styles | `app/globals.css`: Insights, Article, Initiatives, Gallery and Contact blocks |
| Author card fix | `.article-author` without a portrait now uses one column (before, the text sat in the narrow portrait column). |
| **Clean-up** | **87 unused CSS rules removed** from `globals.css` (the old portfolio rows, filters and facts, the editorial list, the article cards and grid, the old initiatives cards, `career-nav`, `language-list`). Two shared rules had only their unused selectors removed. `globals.css` went from 1,545 to 1,466 lines. Only rules whose every selector named a class no longer used anywhere in the source were removed. |

## 3. Tests

| Suite | Result |
|---|---|
| Backend | Not changed in parts 2 and 3. 314 OK (part 1). |
| Frontend `tsc --noEmit`, `npm run lint`, `npm run lint:colours` | Pass |
| Frontend unit (Vitest) | **285 passed** |
| Playwright e2e (production build, fixture backend), all of R7 | **217 passed, 0 failed, 14 skipped** on the final build including the CSS clean-up (199 before R7; +18). No CSS optimiser warnings. After one last CSS-only fix (the author card without a portrait put its text in the 96 px portrait column), the 93 tests in the R7, axe, Insights and article specs passed again. |

New and changed tests:
- `frontend/tests/e2e/specs/page-redesign-r7c.spec.ts` (5):
  - Insights: one featured card unfiltered, none filtered; the generated cover; tags hidden until More filters; topic
    chips; topic page links;
  - Article: the topic chip; the 4 share links with the encoded address and `rel="noopener noreferrer"`; Copy link;
    the author card;
  - Initiatives: the hero and the stage badge;
  - Gallery: album cards; album chips with `aria-pressed`;
  - Contact: the form region and channel list; Name and Email on one row at 1280 px and stacked at 390 px.
- `tests/e2e/specs/insights-work-gallery.spec.ts`: opens "More filters" before choosing the tag.
- `tests/unit/brand/contrast.test.ts`: `.insight-cover-topic` (highlight on the primary colour) added to the allowed
  list.
- The axe checks (light at desktop and mobile; dark through the R3 spec) cover every redesigned page and pass.

## 4. Decisions
1. **The enquiry type stays a dropdown.** The proposal asks for chips with icons. The dropdown is preselected from
   `?type=` (used by every "Discuss your project" and "Invite me to speak" link) and works well with screen readers.
   Chips (a radio group) are a small follow-up if you want them.
2. **No budget or timeline fields on the form.** They are new fields (backend, inbox, privacy note), which belongs to
   a data phase.
3. **No booking embed.** A Calendly/Cal.com link can already be added as a social link, so it shows as a channel
   card. An embed would load a third-party script, which needs your decision first.
4. **Share links are plain links**, never widgets or scripts (privacy, speed).
5. **Impact numbers in the hero are counts of what is published**, not learners or hours. Those would need new
   fields.

## 5. Screenshots (`assets/`)
From the e2e fixture, at desktop and mobile, light and dark, plus print:
- `insights-…`, `insights-fixture-article-…`, `initiatives-…`, `gallery-…` and `contact-…`;
- `work-…`, `work-fixture-project-…` and `services-…` (part 2, recaptured after the clean-up).

## 6. Warnings
1. **Every public page in R7 looks different now** (intended). Report 84's pixel-stable comparison no longer applies
   to these pages. The home page, Now, Uses, Press, Speaking, Library and Links were not part of R7 and are unchanged.
2. **Not seen with your real content.** Please look at each page, especially long titles, many tags, articles without
   covers (generated covers) and the share links.
3. The Studio preview (`/admin/preview/…`) still uses some older layouts. R9 moves it.
4. Nothing committed.

## 7. Owner actions
- Look at Insights, one article, Initiatives, Gallery and Contact (light, dark, phone).
- Optional: mark one article as **Featured** to choose the large card on Insights.
- Optional: in Contact & social, place your main profiles in **hero** so they show on the article author card.
- Commit decision for R3 and R7 (reports 84–87), plus report 83 and the `.gitignore` change.

## 8. Next
R7 is complete. Next in the roadmap: **R8, Studio shell v2** (icon sidebar, top bar, command palette, Dashboard v2,
Studio dark mode; it also clears the 67 Studio palette colours the colour guard lists).
