# 79 — Phase R10 (part 1): Features switches, Testimonials, Service prices, Links page

- **Date:** 17 December 2026
- **Status:** COMPLETED
- **Plan:** `report/72-ui-ux-redesign-proposal/15-implementation-roadmap.md` (R10), owner decisions 4 (Testimonials, Services pricing and /links first, each behind a switch that starts off) and 7 (pricing optional and hidden by default; "From …"; ₦, $ or both; "Contact for a quote")
- **Database:** migration `0046_features_testimonials_pricing_links` (additive: five new optional columns on Service, three new tables) applied to the development database. No deploy, no commit.

---

## 1. What you can do now

### Studio ▸ Site ▸ Features
Three switches, **all off**: **Testimonials**, **Service prices**, **Links page**. Each has a one-line explanation and a link to where its content is edited. Nothing new appears on the site until you switch it on and save, so you can prepare content first. Saving is revision-checked and audited, and refreshes every page.

### Studio ▸ Content ▸ Testimonials
- A list (publish, unpublish or delete several at once) and an editor with: quote, name, relationship (client, colleague, manager, student, partner, other), role, company or school, an optional photo (upload or media library), the case study and/or service it is about, featured, and **"I have their permission to publish this"**.
- **Publishing requires the permission box.** The Studio checks it, and the backend refuses too.
- Under More options: profile link, year, order, publish date.
- When the switch is on, testimonials appear:
  - **under the service** they are about, on Services (heading "What clients say");
  - **on the case study** they are about (heading "What people said");
  - **on the home page** if you add the new **Testimonials** block in Site ▸ Home page (off in "Original"; on in the Developer and Consultant presets).
- Featured testimonials come first. A photo shows only if the image is public; otherwise initials are shown. A link to a draft case study or service is never exposed.

### Studio ▸ Content ▸ Services: price (optional)
- **Show a price:** "Do not show a price" (default), "From a starting price" or "Contact for a quote".
- "From": naira, dollars or both (whole amounts; "500,000" is accepted), per project, month, day or hour, and an optional note.
- A live preview shows how it reads, for example **"From ₦500,000 / $350 per project (depends on scope)"**.
- Shown on Services only when **Service prices** is switched on.

### Studio ▸ Site ▸ Links page (`/links`)
- One page of big buttons for your Instagram, TikTok or X bio, with your portrait (initials if none), name, headline and social icons added for you.
- Add, edit, delete, **move up/down**, **highlight** (main colour) and hide/show buttons.
- Addresses accept only a path on your site, https, mailto: or tel:. Anything else (e.g. `javascript:`) is refused by the Studio and the backend.
- Switched on, `/links` joins the sitemap. It is not added to the menus: it is meant for bios.

### Site text
Three new phrases: "What people said" (case study), "What clients say" (services) and "Contact for a quote".

**Your site now:** every switch is off, so nothing changed. Home page: **0 changed pixels** against R6. `/links` is hidden, and no price or testimonial shows.

## 2. What was built

| Area | Files |
|---|---|
| Models `SiteFeatures`, `Testimonial`, `LinkItem`; price fields and rules on `Service` | `backend/core/models.py`, migration `0046` |
| Feature registry and lookup | `backend/core/features.py` |
| Studio `GET/POST /api/v1/admin/site-features`; public `/api/v1/public/testimonials` and `/api/v1/public/links/<slug>` (404 when off) | `backend/core/features_views.py`, `urls.py` |
| Testimonials and links in the existing editorial admin (`/admin/editorial/testimonials`, `/links`); photo recorded as media usage | `backend/core/influences_views.py` |
| Service `price` in the public payload (null unless switched on) | `influences_views.py` |
| Site data `features`; home `testimonials` block and data; Studio "has content" | `content_views.py`, `serializers.py`, `home_layout.py`, `home_views.py`, `home_layout_views.py` |
| Analytics accept `/now`, `/uses`, `/press`, `/links` page views | `backend/core/analytics.py` |
| Price parsing and formatting; testimonial parsing; fetchers | `frontend/lib/price.ts`, `lib/testimonials.ts`, `lib/public-features.ts`, `lib/public-site.ts`, `lib/public-editorial.ts`, `lib/public-home.ts` |
| Public UI | `components/public/testimonials.tsx`, `links-page.tsx`, `services-pages.tsx`, `portfolio-pages.tsx`, `homepage.tsx`, `app/(public)/links/page.tsx`, sitemap, CSS (tokens only) |
| Studio | `components/admin/site/features-page.tsx`, `testimonials/testimonials-editor.tsx`, `links/links-editor.tsx`, price fields in `services/services-editor.tsx`, Home page badge, sidebar, routes, allowlist, revalidation |

## 3. Tests

| Suite | Result |
|---|---|
| Backend full suite (disposable PostgreSQL 18) | **302 tests OK** (+5) |
| `makemigrations --check`, `gen:api` | Pass |
| Frontend `tsc`, `npm run lint` | Pass, 0 warnings |
| Frontend unit | **248 passed** (+9) |
| Playwright e2e (production build, fixture backend) | **177 passed, 0 failed**, 10 skipped |

New:
- `backend/tests/test_features_r10.py`:
  - switches start off, are superuser-only, revision-checked and audited, and refuse unknown keys;
  - prices hidden until switched on; "from", "quote" and "hidden" modes; a starting price required for "from";
  - testimonials need permission and the switch; featured first; drafts hidden; private photos and draft case studies never exposed; media usage recorded;
  - the home block appears only with the switch;
  - links: unsafe addresses refused, drafts hidden, order kept, 404 when off.
- `frontend/tests/unit/brand/features-r10.test.tsx`:
  - price formatting (₦, $, both, units, custom quote text) and malformed prices hidden;
  - testimonial parsing (unsafe links and slugs dropped) and the card (linked name with `nofollow`, initials);
  - the home block and its limit; feature parsing;
  - proxy allowlist and cache rules.
- `frontend/tests/e2e/specs/features-r10.spec.ts`:
  - Features switches save;
  - a testimonial refused without permission, then published, hidden while off, then shown under the service, on the case study and on the home page;
  - a price set with its preview, hidden while off, then shown;
  - links added (an unsafe address refused), reordered and highlighted, shown in order on `/links`, hidden again when off.

## 4. A correction to report 78, and an existing behaviour found

Report 78 said a page that is switched off "returns not found (404)". That is what a **signed-in** browser gets. An **anonymous visitor** gets the "Page not found." page with status **200** and a `noindex` tag. The same is true, and was already true before R6, for an unknown article, case study or photo (`/insights/no-such-article` etc.). A completely unknown address (`/no-such-page`) is a real 404.

**Why:** public pages are streamed. If "not found" is discovered after streaming has started, Next.js can only mark the page `noindex`; it cannot change the status code.

**Impact:** visitors see the right page and search engines do not index it, so nothing private is shown and SEO is safe. Some crawlers and tools report it as a "soft 404".

**Change:** the tests for `/now` and `/links` now check what a visitor really gets (a cookie-free request: the not-found page, `noindex`, and none of the hidden text) instead of the status code.

**Recommendation:** in R12 (final polish), return real 404s for these routes by checking existence before the page starts streaming. This is not a regression, so it was not changed here.

## 5. Screenshots

`assets/after/`:
- `home-desktop.png`, `services-desktop.png`: your site, unchanged.
- From the e2e fixture, with sample data:
  - `studio-features-off.png`, `studio-testimonials-list.png`, `studio-testimonial-editor.png`, `studio-service-price-fields.png`, `studio-links.png`;
  - `public-services-price-testimonials.png`, `public-home-testimonials.png`;
  - `public-links-desktop.png`, `public-links-mobile.png`, `public-links-mobile-dark.png`.

No sign-in to your real Studio was used.

## 6. Notes

- Testimonials use the existing publish workflow (draft, scheduled, published, archived) and the same list and editor patterns as Services.
- Prices are never guessed. Anything malformed hides the price instead of showing a wrong one.
- No structured data (review stars) is added for testimonials. Google does not show self-published reviews about yourself, and marking them up can be treated as spam.

## 7. Owner actions (optional)

1. Ask two or three clients or students for a short quote and their permission (an email is enough). Add them in **Testimonials**, then switch on **Testimonials** in **Features** and the **Testimonials** block in **Home page**.
2. Decide whether to show prices. If yes, set them on each service (or "Contact for a quote") and switch on **Service prices**.
3. Add 3–5 buttons in **Links page**, switch it on, and put `https://<your domain>/links` in your social bios.

## 8. Next

R10 part 2 (Speaking, Library, Awards, Languages, FAQ, Stats band, "How I work" steps), or R3 (design system).
