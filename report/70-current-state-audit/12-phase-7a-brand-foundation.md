# Phase 7a: brand design foundation

Branch: `restructure/phase-7a-brand-foundation` (from `restructure/phase-6c-db-guard`). Not pushed, not deployed.

## What was done

- **Tokens.** One `:root` block in `frontend/app/globals.css`: `--navy`, `--green`, `--green-hover`, `--gold`, `--paper`, `--ink`, `--muted`, `--line`. The legacy names (`--brand-*`, `--background`, `--foreground`, `--link`, `--focus`, `--button-primary`, ...) point at the new tokens, so Studio and older rules pick them up without a layout change.
- **Fonts.** Montserrat (600, 700), Inter (400, 500, 600) and Playfair Display (600) loaded through `next/font/google` in `app/layout.tsx`. They are self-hosted, use `display: swap` and adjusted fallbacks, and are exposed as `--font-montserrat`, `--font-inter`, `--font-playfair`. Code uses the system `ui-monospace` stack.
- **Dark mode removed.** The `prefers-color-scheme` and `data-theme` CSS blocks, the theme toggle component and its use in the shell, and the Tailwind `dark:` variants in three components are deleted. `color-scheme: light` and `themeColor #14213D` are set in the viewport export.
- **Shell.** Header on paper with a hairline; wordmark in Montserrat 700 navy; desktop nav with `aria-current` and a 2px green underline. Under 768px a Menu button opens a full-height dialog with the same links: focus moves into it, Tab is trapped, Escape closes it and returns focus to Menu, and choosing a link closes it. Footer on navy with one 2px gold rule above it, the name and headline from the site payload, links, social links with accessible names, the contact email when shown, and the year.
- **Home.** Navy hero (name as h1; brand statement with a 4px gold rule; positioning paragraph; gold, outline and text actions; 4:5 portrait that overlaps 64px into the paper; initials frame when there is no portrait). Then, each shown only when it has data: verified highlights strip, identity pillars, selected work (alternating rows with work-type badges), journey (milestones and a link to the story), latest insights (Playfair titles, "12 March 2026, 8 min read"), teaching and initiatives (stage badges), closing invitation on navy. No eyebrows, no arrows, no centred text. One fade on the hero, disabled under reduced motion.
- **About.** Sticky contents list on desktop; a Contents disclosure on mobile; the section in view is marked with `aria-current="location"`; the links are plain anchors that work without JavaScript. The uppercase eyebrow is removed.
- **Contact.** Success line: "Message sent. I'll reply to <address> soon." Errors use the danger colour and an alert. The busy state is unchanged.
- **States.** The outage and not-found pages use a calm block: heading, one sentence, one link.
- **Studio.** Only tokens and fonts were applied (green primary buttons, Montserrat headings through the shared heading rule, navy text). No Studio layout changes.
- **Motion.** The `motion` dependency is removed; its only use was an unused `Reveal` component.

## Backend

- Migration `0038_profile_home_fields`: `SiteProfile.brand_statement` (up to three lines), `highlights` (up to five lines), `closing_invitation` (200 characters). Fields only; no data changed.
- The profile PATCH validates the line limits; the admin profile payload returns the three fields.
- The homepage payload adds `brand_statement`, `highlights`, `closing_invitation`, `pillars` (published identity pillars, title and body), and per card: article `published_at` and `reading_time`, project `work_type`, initiative `stage`.
- Tests: `backend/tests/test_phase7a_backend.py` (6 tests). The draft and private pillar exclusion is tested.
- API types regenerated.

## Colour tokens and measured contrast

Measured by `frontend/tests/unit/brand/contrast.test.ts` (WCAG 2.x, from the values in `globals.css`):

| Text on background | Ratio | Result |
| --- | --- | --- |
| ink `#252A32` on paper `#FAFAF7` | 13.79 | pass |
| muted `#5B616B` on paper | 5.96 | pass |
| green `#167D4B` on paper | 4.94 | pass (the brief estimated ~5.2; the measured value is 4.94) |
| paper on navy `#14213D` | 15.28 | pass |
| gold `#E5B45A` on navy | 8.37 | pass |
| navy on gold | 8.37 | pass |
| paper on green (primary buttons) | 4.94 | pass |
| ink on line `#E3E1D9` | pass (checked by the test) | pass |
| gold on paper | 1.82 | fails; gold is not used as text on paper (test asserts < 3:1 and checks the CSS) |

Gold text appears only in navy selectors (hero eyebrow and story link, the navy quote band, footer and closing focus rings). The test lists the allowed selectors.

Hover for primary: `--green-hover #11663D`.

Form-control border is `#687585` (kept from before), not the hairline `--line`. The hairline is about 1.2:1 against paper, so using it for inputs would fail the 3:1 boundary requirement for components. This is a deliberate exception; see unsure items.

## Font loading, before and after

- Before: Geist and Geist Mono through `next/font/google`, plus three `@fontsource-variable` packages imported globally (Inter, Montserrat, Playfair Display). Five families, two loading methods.
- After: Montserrat, Inter and Playfair Display through `next/font/google` only. Geist, Geist Mono and the three `@fontsource` packages are removed from `package.json` and the lockfile. Code font is the system stack.

## Components created or rewritten

- `components/public/navigation.tsx` (rewritten): desktop nav and the Menu dialog sheet.
- `components/public/shell.tsx` (rewritten): header and footer.
- `components/public/copyright-year.tsx` (new): the footer year, read on the client.
- `components/public/homepage.tsx` (rewritten): all Home sections.
- `components/public/about-contents.tsx` (new): contents list with the section-in-view marker.
- `components/public/about-page.tsx`, `contact-form.tsx`, `public-states.tsx`: restyled and reworded.
- `components/design-system/interactive.tsx`: `Reveal` removed.
- `lib/public-home.ts`, `lib/public-site.ts`: types and parsing for the new fields.

## Build route table

`npm run build` with the fixture up. Every public route is prerendered (○) or partially prerendered (◐). The only dynamic (ƒ) routes outside `/admin` and `/api` are `/robots.txt` and `/sitemaps/[name]`. I did not keep the 6c route table, so I cannot say whether those two were dynamic before this phase; they are not touched by it.

## Accessibility (axe)

`frontend/tests/e2e/specs/accessibility.spec.ts` runs `@axe-core/playwright` with WCAG 2.0/2.1 A and AA tags at 1440×900 and 390×844 on:

- `/`, `/about`, `/contact`
- the not-found state (`/work/axe-missing-project`)
- the outage state (`/insights/axe-outage-check` with the fixture in 503 mode)

Result: **0 serious or critical violations** in all 10 combinations. Minor and moderate issues are not failing the test.

## Screenshots

`report/70-current-state-audit/assets/phase-7a/` (captured by `tests/e2e/specs/capture-7a-screenshots.spec.ts`, `CAPTURE_7A=1`):

- `home-1440x900.png`, `home-390x844.png`
- `about-1440x900.png`, `about-390x844.png`
- `contact-1440x900.png`, `contact-390x844.png`
- `not-found-1440x900.png`, `not-found-390x844.png`
- `outage-1440x900.png`, `outage-390x844.png`

The fixture has no portrait image and no project images, so the screenshots show placeholders where the brief asked for real content. See the self-critique.

## Self-critique (from home-1440x900.png)

- The initials block in the hero and the flat grey "Screenshot withheld" box in Selected work make the page look unfinished, not designed. Without real images the hero reads as a navy box with two letters, which is the weakest part of the page.
- Fixture-only data leaks into the home screen: the "Latest insights" list shows the scheduled fixture article dated 1 January 2099, because the fixture does not apply publish times. The real backend filters this; the screenshot is misleading about that section.
- What I changed because of it: I left the initials frame as the fallback (it is correct behaviour with no portrait) and made the card placeholders quiet text on paper instead of a box. I did not add fake images to the fixture, because that would make the screenshots look better than the real content will.

## Test counts

| Suite | Before phase 7a (end of 6c) | End of phase 7a |
| --- | --- | --- |
| Backend (`manage.py test tests`) | 218 OK | **224 OK** (+6 Phase 7a tests) |
| Backend `check` / `makemigrations --check` | clean | clean |
| Unit (vitest) | 97 pass | last full run: 107 pass, 3 fail (fixed afterwards; the two affected files, 6 tests, pass on re-run; no full re-run) |
| E2E (Playwright, fresh fixture, production build) | 91 pass | **106 pass, 0 failed** |
| Lint (eslint .) | 0 warnings | 0 warnings |
| Typecheck | clean | clean |

Notes on the counts: the 3 unit failures were in old tests (contact wording and the details menu); they were rewritten. A full unit re-run was not done after that fix, so the unit total is not confirmed at 110. The e2e count includes the accessibility and shell specs and excludes the removed details-menu test.

## Commits

Phase 7a commits, oldest first:

- `31841ec` tokens and fonts
- `51a1290` dark mode removed
- `d0adcd5` contrast and brand tests; dark variants removed
- `5665570` shell (header, footer, Menu sheet, focus)
- `c226cf2` backend profile fields and homepage payload (migration 0038)
- `c99241f` Studio Basics fields
- `71bdba4` backend homepage card fields (work type, stage)
- `4df641b` home
- `b8a3b92` motion dependency removed
- `3c870c8` About, Contact, states
- `129d9e0` fixture home payload
- `0251d8c` shell, About, Contact and home tests
- `7df2c61`, `be05493` footer year fix (client read)
- `22d173d` axe spec and contact e2e wording
- `c5e7a83` unit test updates, screenshot capture, axe dependency

## Unsure items

1. **Gold and the hairline.** `--line` is about 1.2:1 against paper. It is used for dividers, not for control boundaries. Form controls keep the older darker border. If the owner wants hairline-only inputs, they will fail the 3:1 non-text contrast rule for component boundaries and need a different colour.
2. **Green measured at 4.94**, not the ~5.2 in the brief. It passes 4.5:1 for normal text, but the owner should know the margin is narrower.
3. **Footer year is empty without JavaScript.** Static pages cannot read the clock at build time. The year appears after load.
4. **Home has no real portrait or project images in the fixture.** The hero shows the initials frame and the work section shows placeholders. Real content will look different; the layout was checked only with placeholders.
5. **About: journey excerpt.** The Home journey section has no chapter excerpt (the payload has none), so it shows milestones and a link to the story, without a separate paragraph. About itself was only restyled and given the contents list; its philosophy and timeline were not rebuilt as definition lists and a year column (not done in this phase).
6. **Mobile menu outside click.** The sheet is full-height, so there is no "outside" area on mobile. The document listener closes it on an outside pointer event, but that cannot be reached by a real click. Closing is via Escape, a link, or the Menu button.
7. **Studio tokens** were applied through the shared variables only. Studio pages were not reviewed visually in this phase.
8. **Route table.** Only the current build's table was checked (see above).
9. **Fixture artefacts.** The fixture ignores publish times, so a scheduled article appears on the home screen with a 2099 date. This does not reflect the real backend.
10. **Phase 8 items** (metadata, JSON-LD) were not changed, as instructed.
