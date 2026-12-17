# 12 — Data model and API changes (summary for developers)

This collects every database change proposed in files 03, 04, 09 and 10 in one place. It also covers the API endpoints and how to migrate safely.

## 1. New tables

| Table | Purpose | File |
|---|---|---|
| `SiteTheme`, `SiteThemeVersion` | Colours, fonts, style, logo; history | 03 |
| `HomeSection` | Home page builder | 09 |
| `NavigationItem` | Header, "More", footer columns, mobile tab bar | 09 |
| `SiteCopy` | Every public label/heading override (per locale) | 09 |
| `SitePage` | Now, Uses, Press, Privacy, custom pages (Tiptap body) | 09 |
| `Redirect` | 301/302 redirects managed in the Studio | 05 |
| `Testimonial` | Social proof | 10 |
| `Stat` | Home/impact numbers | 10 |
| `FAQ` | Questions on Services/Contact/Speaking | 10 |
| `ProcessStep` | "How I work" | 10 |
| `Award`, `Language`, `Volunteering`, `Publication` | Résumé completeness | 10 |
| `SpeakingTopic` (+ extend `SpeakingEvent`) | Speaking page | 10 |
| `LinkPageItem` | /links page | 10 |
| `Series` | Article series | 10 |
| `PartnerLogo` (or reuse `CareerOrganization.logo`) | Logo wall | 10 |

## 2. Changed tables

| Table | Change |
|---|---|
| `SiteProfile` | + `is_primary` (unique true), availability fields, quick facts, time zone, short/long bio, signature, cover, intro video |
| `SiteSettings` | + phone, WhatsApp message, booking URL, response-time text, uploaded résumé file, header/footer settings, SEO verification codes, notification receiver email |
| `SocialLink` | + `platform`, `handle`, placement flags, `is_primary`, `follower_count`; `label` becomes optional |
| `CareerOrganization` | + `logo`, `industry`, `location` |
| `IdentitySection` | + `period_label`, `image`, `pull_quote`, `category`, `icon`, `link_url` (validated per kind in `clean()`) |
| `Skill` | + `logo_key`, `years`, `level`, `url` |
| `Project` | + `team_size`, `platforms`, `status`, `device_frame`, `accent_color`, `testimonial` |
| `ProjectSection` | + `inherit_publication` (default `True`), `image`, `callout` |
| `Service` | + `icon`, `price_from`, `currency`, `price_unit`, `price_note`, `duration_text`; deliverables → `ServiceDeliverable` rows or a JSON list |
| `Influence` | + `kind`, `image`, `quote` |
| `Initiative`/`Programme` | + `logo`, `cover`, `apply_url`, metrics rows |
| `ContactMessage` | + `phone`, `budget_range`, `timeline`, `source_page`, `label` |

## 3. Public API (read, cached, no auth)

Prefer **one "site bundle" endpoint** that every public page needs, so the site does one fast request instead of several:

```
GET /api/v1/public/site/<slug>
{
  "profile":   { name, headline, portrait, availability, location, time_zone, quick_facts… },
  "theme":     { colours…, fonts…, style…, logo… },
  "navigation":{ header:[…], more:[…], footer:{explore:[…], resources:[…]}, cta:{label, href} },
  "channels":  [ {platform, url, label, placements, primary} … ],
  "copy":      { "work.hero.title": "…" … }        // overrides only
  "footer":    { tagline, cta, note, show_local_time }
}
```
- Cached with tags `site`, `theme`, `navigation`, `copy`, so publishing one part revalidates only that part.
- The existing `/public/site-settings/<slug>` stays until the frontend is switched over, then it is removed.

Other new public endpoints: `/public/home/<slug>` (sections with their resolved content), `/public/pages/<slug>/<page>`, `/public/testimonials`, `/public/faq?scope=`, `/public/links/<slug>`, `/public/speaking`, `/public/library`, `/public/redirects` (for build-time `redirects()` or the proxy).

## 4. Studio API (superuser only, CSRF, revision checks)

Follow the existing pattern in `backend/core/urls.py` (`*AdminList` / `*AdminDetail` with `expected_revision`). New:

- `GET/PATCH /api/v1/admin/theme` (+ `POST …/publish`, `GET …/versions`, `POST …/versions/<id>/restore`, `POST …/preview-token`)
- `GET/PUT /api/v1/admin/home-sections` (bulk save of order + settings in one transaction)
- `GET/PUT /api/v1/admin/navigation`
- `GET/PATCH /api/v1/admin/copy` (bulk upsert, `DELETE` key = reset)
- CRUD for `pages`, `redirects`, `testimonials`, `stats`, `faqs`, `process-steps`, `awards`, `languages`, `link-items` …
- `POST /api/v1/admin/organisations/merge` `{keep_id, merge_ids[]}`: moves every foreign key, then deletes the others, in one transaction, and writes the audit log.
- `POST /api/v1/admin/projects/<id>/publish-with-children`
- `GET /api/v1/admin/health-report`: data for the Dashboard's "Needs attention" (draft children, small images, duplicate organisations, stale pages, slow endpoints).

Each new route must be added to the frontend allow-list (`frontend/lib/studio-allowlist.ts`) and the e2e fixture backend (`frontend/tests/e2e/fixture-backend.mjs`). Regenerate `lib/schema.generated.ts` (`gen:api`).

## 5. Migration plan (safe and reversible)

1. **Additive migrations only** at first: new tables and nullable/defaulted columns. No renames or drops in the same release.
2. **Data migrations:**
   - Create `SiteTheme` from today's hard-coded values, so the site looks identical.
   - Guess `SocialLink.platform` from URL hosts.
   - Create `HomeSection` rows that reproduce today's home order.
   - Create `NavigationItem` rows from today's `HEADER_KEYS` and `FOOTER_EXTRA_KEYS`.
   - Set `SiteProfile.is_primary` on the profile whose slug equals `SITE_PROFILE_SLUG`.
   - Split the single "value" identity row (six values joined by `·`) into six rows. **Owner approval needed**, because it changes content. Offer it as a Studio button rather than an automatic migration.
3. Switch the frontend to the new endpoints behind feature flags. Keep the old ones for one release.
4. Remove the old endpoints, env variables (as overrides only) and CSS aliases.
5. Per `DEVELOPMENT_POLICY.md`: run migrations only on an explicitly identified safe development database first; test on a disposable PostgreSQL (the test suite already uses one at `127.0.0.1:55432`).

## 6. Performance rules for the new endpoints

- Every list endpoint uses `select_related`/`prefetch_related`. Add a test that asserts a **maximum query count** (`assertNumQueries`), for example ≤ 15 for the site bundle and ≤ 25 for the career page. Today the career endpoint runs 140 queries (file 13).
- Media URLs are built from stored `public_id` values without extra queries.
- Responses are cached by Next.js tags; the backend can add `Cache-Control: public, s-maxage=60, stale-while-revalidate=600` for public reads.
