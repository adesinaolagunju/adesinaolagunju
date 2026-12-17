# 15 — Implementation roadmap

Phases are ordered so that each one ships something visible and leaves the site working. Sizes are rough (S ≈ 1–2 days, M ≈ 3–5 days, L ≈ 1–2 weeks of focused work). Every phase follows `DEVELOPMENT_POLICY.md`: a numbered report, tests, and no deploy or production data change without approval.

| Phase | Scope | Size | Depends on | Visible result |
|---|---|---|---|---|
| **R0 — Fix first** | Career endpoint N+1 (query-count test), gallery dialog CSS, article author display name, hide empty groups, hide "Dates withheld", image upscaling guard | S | — | Experience page works; gallery bug gone |
| **R1 — Theme engine** | `SiteTheme` model + migration with today's values, public theme endpoint, server-rendered CSS variables, token rename with aliases, contrast validator (Python + TS), Appearance screen (presets, colours, fonts, style, live preview with signed token), version history | L | R0 | Owner changes the brand colours and fonts from the Studio |
| **R2 — Social icons & channels** | `SocialLink.platform/handle/placements` + data migration, platform registry + icons, `channels` in the site payload, footer/contact/hero icon rows, Contact & social screen with searchable dropdown and drag order | M | R1 (tokens) | Footer and contact show icon buttons; the Studio has the platform dropdown |
| **R3 — Design system v2** | `components/ui/*` (Radix/React Aria + tokens), cards, DeviceFrame, Lightbox, Carousel, CommandPalette, dark mode, prose styles, reduced motion, CI lint for raw hex values | L | R1 | Consistent, modern components across the site |
| **R4 — Header, footer, navigation builder** | `NavigationItem`, header/footer settings, availability pill, local time, mega "More" menu, mobile sheet with icons, footer accordions, CTA band, back to top | M | R2, R3 | New header and footer |
| **R5 — Home page builder** | `HomeSection` model + data migration of the current order, home API, block components (hero variants, quick paths, stats, logos, featured work bento, services, skills, journey, certifications, insights, impact, gallery, CTA), Studio builder with drag and preview, layout presets | L | R3, R4 | New home page, fully editable |
| **R6 — Site text & simple pages** | `SiteCopy` + defaults dictionary + Studio "Site text" screen; `SitePage` (Now, Uses, Press, Privacy, custom); SEO & sharing settings in the database; `Redirect` table + proxy | M | R3 | Every public word editable; new pages |
| **R7 — Page redesigns** | About (chapter cards, visual timeline, values icons), Résumé (rename + print + grouped roles + logos), Work + Case study (facts bar, metrics, gallery, inherit publication), Services (pricing, process, FAQ), Insights + Article (covers, share, author), Impact, Gallery, Contact (channel cards, chips, booking) | L | R5, R6 | The whole public site in the new look |
| **R8 — Studio shell v2** | Icon sidebar with groups, top bar (save state, preview, view site, notifications, avatar menu), command palette, Dashboard v2 (profile strength, needs-attention checks, stats), shared list pattern (cards/table, bulk), Studio dark mode, mobile drawer | L | R3 | The Studio looks and feels like a modern builder |
| **R9 — Studio editors v2** | Two-column editor with side panel and live preview for every type, autosave drafts, organisation merge tool, skills board, bulk certificate and gallery upload, timeline editor, publish-with-children | L | R8 | Faster, clearer editing |
| **R10 — New content types** | Testimonials, Stats, FAQ, Process steps, Awards, Languages, Speaking topics + page, Links page, Library, Series | L | R7, R9 | Richer site |
| **R11 — No-code productisation** | `is_primary` profile, Domain & URLs/notification settings, setup wizard, JSON Resume and LinkedIn-export import, full export, feature toggles, in-app help | L | R1–R10 | A new owner can launch without code |
| **R12 — Polish & launch** | Lighthouse/axe on every preset in light and dark, visual regression screenshots, performance budget, before/after report, owner sign-off | M | all | Launch |

## Suggested first three steps

1. **R0** (small, urgent): the Experience page is down and the gallery shows a stray lightbox.
2. **R1 + R2** together: these are the two things the owner asked for by name (brand colours in the Studio; social icons with a platform dropdown).
3. **R4** (header and footer): the most visible improvement on every page.

## Decisions needed from the owner before starting

| # | Question | Default if no answer |
|---|---|---|
| 1 | Keep the current brand (navy/green/gold, Montserrat/Inter/Playfair) as the starting preset? | Yes |
| 2 | Offer dark mode to visitors (toggle) or keep light only? | Toggle, default light |
| 3 | Rename public pages (Experience → Résumé, Initiatives → Impact)? | Keep labels, allow renaming in Studio, keep URLs |
| 4 | Which new sections matter most: testimonials, pricing, speaking, library, /links, /now, /uses, press kit? | Testimonials, pricing, /links first |
| 5 | Product direction: one site per install (recommended), one-click deploy, or hosted multi-owner service? | One site per install |
| 6 | Use a UI primitives library (Radix or React Aria + shadcn-style components), or keep everything hand-written? | Use Radix + shadcn-style |
| 7 | Show prices on Services? In which currency (₦, $, both)? | "From" price optional, owner chooses currency |

## Testing strategy for every phase

- Backend: model validation, serializer allow-lists, contrast maths, query-count assertions, permission tests (superuser only), audit log entries.
- Frontend unit (Vitest): theme CSS generation, copy fallback, platform URL building, icon accessible names.
- E2E (Playwright, fixture backend): Studio change → public page reflects it, for theme, social links, home sections, navigation and copy.
- Accessibility: axe on all public pages for each preset, light and dark.
- Visual: before/after screenshots stored in `report/<phase>/assets`, desktop and mobile.

## Owner decisions (16 Dec 2026)

These replace the "default if no answer" column above.

1. **Brand preset:** keep the current brand (navy/green/gold, Montserrat/Inter/Playfair) as the default preset, named **"Original"**. Add 2–3 extra presets. Nothing changes on the live site unless the owner picks a preset in the Studio.
2. **Dark mode:** visitor toggle, default light, the choice is remembered. Every preset must pass the contrast validator in **both** light and dark.
3. **Page names:** keep current labels and URLs (`/experience`, `/initiatives`). Labels can be renamed in the Studio. If a URL ever changes, a 301 is added automatically through the `Redirect` table.
4. **New sections, in order:** first Testimonials, Services pricing, `/links`; next `/now`, `/uses`, Press kit; later (R10 or after) Speaking, Library. **Each new section sits behind a feature toggle, off by default.**
5. **Product direction:** one site per install.
6. **UI library:** Radix with shadcn-style components, styled only with theme tokens (no raw hex values).
7. **Pricing:** optional and hidden by default. When shown: "From …". Currency per service: ₦, $, or both (for example "From ₦500,000 / $350"). "Contact for a quote" (no price) is also allowed.

**Order of work:** R0 → numbered report → R1 + R2 together → R4. No deploy, no production data change and no destructive migration without explicit approval. The site keeps working at the end of every phase.
