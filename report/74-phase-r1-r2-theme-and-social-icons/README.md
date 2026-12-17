# 74 — Phases R1 + R2: brand theme (Appearance) and social icons

- **Date:** 16 December 2026
- **Status:** COMPLETED WITH WARNINGS (all R1 + R2 work done and verified; the 4 pre-existing Playwright failures from report 73 §5 remain)
- **Plan and decisions:** `report/72-ui-ux-redesign-proposal/03-…`, `04-…`, `15-implementation-roadmap.md` §"Owner decisions (16 Dec 2026)"
- **Database:** migration `0042_site_theme_and_social_platforms` (additive only) was applied to the **development** database in `backend/.env`, which the owner confirmed is for development only. No deploy, no commit.

---

## 1. What you can do now

### Studio ▸ Site ▸ Appearance (new, R1)
- **Presets:** **Original** (navy/green/gold, Montserrat/Inter/Playfair; the default), **Terracotta**, **Ocean**, **Forest**. Clicking a preset changes **only the form and the live preview**. The public site changes only when you press **Publish theme**.
- **Colours:** Primary, Accent, Highlight, Background, Cards, Text, each with a colour picker and a `#RRGGBB` field. Hover, secondary text, lines, borders and the whole dark palette are derived from these.
- **Fonts:** headings, body text, and article titles/quotes, from 8 self-hosted fonts.
- **Dark mode:** "Let visitors switch to dark mode" (on by default, as decided). This adds a sun/moon button to the site header. Light is always the default, and a visitor's choice is remembered in their browser. Optional overrides for the dark background, cards, text and accent.
- **Readability check:** every colour pair is checked against WCAG AA in **light and dark**. **Publish is blocked while any pair fails**, and the failing pair is named in plain words. If your accent is too light for link text, links automatically use a darker shade of it and the screen tells you.
- **Live preview:** a mini page (header, hero, card, form field, button, article title, footer icons) in light or dark.
- **History:** the last 10 published themes. "Load this version" puts one back in the form; publish it to restore it. The newest 20 are kept.

### Studio ▸ Profile ▸ Social profiles (rebuilt, R2)
- **Add a profile** opens a **searchable picker with icons**, about 80 platforms grouped as Social, Professional, Code, Creative, Writing, Video, Audio, Messaging, Academic, Support, Booking, Links and Other.
- Type a **username** (for example `@yourname`; the address is built for you) or paste the full address. An address on the wrong site is refused ("This is not a GitHub address.").
- For each link, choose where it shows: **Footer**, **Contact page**, **Home page hero**. Reorder with ↑ ↓, edit, or remove. A **footer preview** shows the result.
- Email and WhatsApp still come from Contact & display (with their privacy switches) and appear as icons too.

### Public site
- **Footer:** email, WhatsApp, LinkedIn, GitHub, X, Instagram, TikTok and Facebook are now **round icon buttons** under "Connect" (each has a tooltip and a screen-reader name), replacing the underlined words and the long email address.
- **Contact page:** "Other ways to connect" is a list of **cards with icons** (WhatsApp in the accent colour) showing each address.
- **Home hero:** shows the links you mark "Home page hero" (none yet; your 6 existing links default to footer and contact page).
- **Header:** the dark-mode button.
- **Nothing else changed visually:** with the Original preset, the home page above the footer is **pixel-identical** to before (screenshot comparison, 0 changed pixels).

## 2. What was built

| Area | Files |
|---|---|
| Colour engine: presets, derived light and dark tokens, contrast validator (backend is the single source) | `backend/core/theme.py` |
| Models `SiteTheme`, `SiteThemeVersion`; `SocialLink.platform/handle/show_in_footer/show_on_contact/show_in_hero/show_in_header/is_primary`, `label` optional | `backend/core/models.py`, migration `0042` (with a data step that set the platform of your 6 links from their addresses) |
| Theme API: `GET /api/v1/public/theme/<slug>`; Studio `GET/POST /api/v1/admin/theme` (revision-checked, audited, versioned) and `POST /api/v1/admin/theme/preview` (stores nothing) | `backend/core/theme_views.py`, `urls.py` |
| Platform registry (names, hosts, handle → URL), validation on create and update, platform catalogue in the Studio list response; public links now carry `platform`, `placements`, `primary` | `backend/core/social_platforms.py`, `content_views.py`, `serializers.py`, `content_services.py` |
| Stylesheet rewritten to **role tokens** (`--color-primary`, `--color-heading`, `--color-link`, `--color-on-primary`, `--color-on-highlight` …), with every old name kept as an alias; the published theme is written into `<head>` for `.site-theme` (the public wrapper) only, so **the Studio keeps its own look** | `frontend/app/globals.css`, `app/layout.tsx`, `app/(public)/layout.tsx`, `lib/theme-tokens.ts`, `lib/public-theme.ts` |
| Fonts: 3 launch fonts unchanged and preloaded, plus 5 variable fonts loaded only when chosen | `frontend/app/fonts.ts` |
| Dark mode: a script in `<head>` applies a remembered choice **before paint** (no flash); the header toggle | `lib/theme-tokens.ts`, `components/public/theme-toggle.tsx` |
| Icons: Simple Icons (CC0) for brands, Lucide for generic symbols; LinkedIn (not in Simple Icons at the brand's request) is a plain "in" monogram drawn for this site | `frontend/lib/social-platforms.ts`, `components/public/social-icons.tsx` |
| Footer, contact page, home hero | `components/public/shell.tsx`, `app/(public)/contact/page.tsx`, `components/public/homepage.tsx`, `app/(public)/page.tsx` |
| Studio screens | `components/admin/appearance/appearance-page.tsx`, `app/(admin)/admin/(studio)/appearance/page.tsx`, `components/admin/social/social-links-editor.tsx`, `components/admin/studio-shell.tsx` (new "Site ▸ Appearance" item) |
| Studio proxy and cache rules: theme saves expire every public page; previews expire nothing | `lib/studio-allowlist.ts`, `app/api/studio/[resource]/route.ts`, `lib/public-revalidation.ts`, `lib/public-tags.ts` |
| **Bug fix found by the new tests:** two Studio saves at the same moment could cancel each other with "403 Request rejected" (each CSRF token fetch replaces the cookie). Studio writes now run one at a time. | `lib/studio-client.ts` |
| New packages | `lucide-react` 1.93, `simple-icons` 16.41 |

**Security:** colours must be `#RRGGBB` and fonts and platforms must be on allow-lists. This is checked on the server and again in the browser before anything is written into CSS, so a stored value cannot inject CSS or script. Every new Studio endpoint is superuser-only behind the existing internal secret, JWT and CSRF checks. Social addresses must be https (http accepted), contain no credentials, and be on the platform's own domains.

## 3. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18.7, `127.0.0.1:55432`) | **276 tests OK** (260 before; +16) |
| `makemigrations --check` | No changes |
| `spectacular --validate` + `npm run gen:api` | Pass; `lib/schema.generated.ts` regenerated |
| Frontend `tsc --noEmit`, `npm run lint` | Pass, 0 warnings |
| Frontend unit (Vitest) | **228 passed** (216 before; +12) |
| Playwright e2e (production build, fixture backend; run from a scratchpad copy) | **162 passed, 10 skipped, 4 failed.** The 4 are the same pre-existing Studio failures as in report 73 §5 (dashboard-attention, insights-editor, llms, work-editor); none involves R1/R2. The axe accessibility specs pass with the new icons and toggle. |

New tests:
- `backend/tests/test_theme_and_social_platforms.py`: every preset passes in light and dark; **Original reproduces the launch stylesheet exactly**; malformed, injected and unreadable values are rejected; the API is superuser-only; save is revision-checked, versioned (20 kept) and audited; preview stores nothing; handle → URL; wrong-site addresses refused; PATCH keeps unspecified fields; public payload; the migration's platform guesses; the frontend icon list matches the backend platform list.
- `frontend/tests/unit/brand/theme-and-social.test.tsx`: Original matches `globals.css`; CSS-injection attempts fall back to Original; the stylesheet is scoped to `.site-theme`; the dark script; revalidation and allow-list rules; icon-only buttons with accessible names; channel order; links cached before R2 still render.
- `frontend/tests/unit/studio-ui/write-queue.test.ts`: concurrent Studio writes are serialised.
- `frontend/tests/e2e/specs/theme-and-social.spec.ts`: footer icons; dark toggle remembered after reload; **choosing Ocean changes nothing until Publish, then the public site uses it**, then Original is restored; adding LinkedIn by username through the picker, the wrong-site error, and removal.
- Updated: `tests/unit/brand/contrast.test.ts` (role token names; the old "no dark theme" check becomes "dark rules apply only to the public site"), `tests/e2e/specs/studio-foundation.spec.ts` (sidebar now includes Appearance), `backend/tests/test_ci_permissions.py` (66 admin write endpoints, was 64).

## 4. Applied to the development database

```
manage.py migrate core 0042   →  Applying core.0042_site_theme_and_social_platforms... OK
Social links after the data step:
  LinkedIn → linkedin, GitHub → github, X → x, Instagram → instagram, TikTok → tiktok, Facebook → facebook
  (all: footer ✓, contact page ✓, hero ✗)
Theme rows: 0  →  the site uses the Original preset until you publish another one.
```

## 5. Screenshots

`assets/before/` (earlier today) and `assets/after/`:
- `footer-desktop.png`, `footer-mobile.png`: the icon footer.
- `contact-*.png`: channel cards.
- `home-*`, `about-*`, `experience-*`: light (unchanged apart from the toggle and footer) and **`*-dark-*`**: dark mode on your real content.
- Studio, from the e2e fixture (no sign-in to your real Studio was used): `studio-appearance.png`, `studio-appearance-ocean-unpublished.png` (Ocean chosen, not yet published, preview updated), `studio-appearance-preview-dark.png`, `studio-social-add-picker.png`, `studio-social-add-form.png`, `studio-social-list.png`. The fixture offers only 4 platforms and a 2-row readability table; your real Studio shows about 80 platforms and 13 checks per mode.

## 6. Warnings

1. **4 pre-existing e2e failures** remain (report 73 §5). Not caused by R0–R2.
2. **Stale dev cache:** right after the change, your running dev server served site data cached before R2 (without `placements`) and three pages returned 500. The icon code now treats such data as footer + contact links (unit-tested), and every page returned 200 afterwards. A fresh build or deploy starts with an empty cache.
3. **Not verified in your real Studio**, because no sign-in was used. The real backend endpoints are covered by the backend tests, and the screens by the fixture e2e. Please sign in and open **Site ▸ Appearance** and **Profile ▸ Social profiles** once.
4. `npm audit` reports advisories in existing dependencies. The two new packages have no install scripts. Not changed here.
5. OG and share images (`app/og`, `opengraph-image`) still use fixed brand colours; they can follow the theme in a later phase.

## 7. Owner actions

- Optional: try a preset in **Appearance**, watch the preview, and publish only if you like it. **Original** brings back the launch look.
- Optional: tick "Home page hero" on 3–4 social links.
- Restart is not needed. Your dev servers on 8001 and 3005 reload code automatically.

## 8. Next

R4 (header, footer and navigation builder): see `report/72-…/15-implementation-roadmap.md`.
