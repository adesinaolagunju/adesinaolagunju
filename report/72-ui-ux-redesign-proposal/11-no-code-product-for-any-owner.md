# 11 — Turning the app into a no-code brand builder for any owner

The owner wants **anyone who has the app** to be able to create their own personal brand site without writing code. This file covers what still needs code or server access today, and how to remove those needs.

## 1. What still requires a developer today

| Need | Where | Proposed no-code replacement |
|---|---|---|
| Which profile the site shows | `SITE_PROFILE_SLUG` env (frontend `lib/public-site.ts`, backend) | **One "primary profile" flag in the database** (`SiteProfile.is_primary`, unique). The env variable becomes an optional override. |
| Site URL (canonical, sitemap, OG) | `NEXT_PUBLIC_SITE_URL`, `PUBLIC_SITE_URL` | A **Domain & URLs** setting in the database. The env var stays as a fallback, and the server always validates against its allowed hosts. |
| Search engine verification | `GOOGLE_/BING_/YANDEX_…_VERIFICATION` env | **SEO & sharing** settings (file 09). |
| Contact receiver email and sender name | `CONTACT_RECEIVER_EMAIL`, `DEFAULT_FROM_EMAIL` env | A **Notifications** setting: "Send new messages to …" (the from-address must stay a verified Resend domain, so the env value is kept as the sender and the owner only chooses the receiver). |
| Colours, fonts, layout | `app/globals.css` | **Appearance** (file 03). |
| Home layout, navigation, all wording | components | **Site builder** (file 09). |
| Debug/test profiles cleanup | Django shell | **Settings ▸ Danger zone ▸ Profiles** list with delete (5 leftover debug profiles exist today). |
| Creating the first admin user | `manage.py createsuperuser` | **First-run setup wizard** (§2), protected by a one-time setup token. |
| Secrets (database, Cloudinary, Resend, JWT, internal auth) | env | **Must stay in env.** Secrets never go in the database or the Studio. The wizard only *checks* that they are present and working, and shows ✓/✗. |

## 2. First-run setup wizard

Shown at `/admin/setup` when the database has no superuser and no primary profile. It requires a `SETUP_TOKEN` env value, entered once, so a stranger cannot claim a fresh deployment.

```
Step 1  System check        ✓ Database  ✓ Media storage (Cloudinary)  ⚠ Email (Resend) not configured  [Continue]
Step 2  Your account        username, email, password, then set up 2-factor authentication (recommended)
Step 3  About you           name, headline, short bio, portrait upload, location
Step 4  What is this site for?   ☑ Get hired  ☑ Win clients  ☐ Teach  ☐ Write  ☐ Speak  ☐ Photography
                            → turns on the matching sections and nav items, picks a home-layout preset
Step 5  Look & feel         choose a palette preset + font pair (live mini-preview)
Step 6  Contact & social    email, WhatsApp, social profiles (platform picker, file 04)
Step 7  Quick start content (optional)
                            import from LinkedIn data export (CSV/ZIP) or a JSON Resume file,
                            or start empty with helpful placeholders (never published automatically)
Step 8  Publish             preview the site → [Go live] or [Keep private while I edit]
```

After the wizard, the Dashboard's **profile strength** checklist (file 08) guides the rest.

## 3. Import and export

| Feature | Format | Notes |
|---|---|---|
| **Import from JSON Resume** | jsonresume.org schema (`basics`, `work`, `education`, `skills`, `awards`, `languages`, `projects`, `volunteer`, `publications`) | Open standard; maps almost one-to-one onto this app's models. All imported rows start as **drafts**. The existing content-import and approval machinery (phase 25, `report/42-phase-25-content-import-editorial-approval.md`) can be reused. |
| **Import from LinkedIn data export** | LinkedIn's "Download your data" ZIP (Positions.csv, Education.csv, Skills.csv, Certifications.csv) | File upload only. No scraping and no LinkedIn API login. |
| **Export everything** | One ZIP: JSON of all content + media list (or media files) + theme | Backup and moving to another host. Also satisfies "my data is mine". |
| **Export résumé** | PDF (exists), JSON Resume, DOCX (optional) | |
| **Theme export/import** | small JSON | Share themes between sites. |

## 4. Single-owner vs multi-owner (a decision for the owner)

| Option | What it means | Effort | Recommendation |
|---|---|---|---|
| **A. Template product (one site per install)** | Each person deploys their own copy (Vercel + Render + Postgres + Cloudinary), then uses the wizard. The code supports one primary profile per database. | Low: this design | **Recommended first.** Matches today's architecture and security model (superuser-only Studio). |
| **B. One-click deploy** | Option A plus "Deploy" buttons and a `render.yaml`/Vercel template that ask for the env values. | Low–medium | Do after A. |
| **C. Hosted multi-tenant SaaS** | One deployment serves many owners on `name.yourbrand.app` or custom domains. Needs tenant isolation on **every** query, per-tenant users (not Django superusers), billing, custom domain TLS, abuse handling, and per-tenant media folders. | High: a different product | Only if the owner wants to sell it as a service. It would be its own project with its own security review. The models already carry `profile` foreign keys, which helps, but the admin permission model (superuser = everything) would have to change. |

## 5. Making the Studio understandable for non-technical owners

- **Plain-language labels:** "Shown on your site" / "Only you can see this" instead of `published` / `approved` / `publish_at`. Keep the technical states internally.
- **Contextual help:** a "?" next to every section opens a short explanation with a screenshot of where it appears on the public site. The existing guides in `report/51-app-system-guide` and `report/59-profile-editor-field-guide` can be turned into in-app help.
- **Templates for writing:** for example, case-study sections pre-filled with guiding questions ("What problem did users have?") shown as placeholders, never published.
- **Safe defaults:** new content starts as a draft; the site is private until the wizard's "Go live"; the theme cannot fail contrast; deleting asks for confirmation and offers undo.
- **Mobile Studio:** quick actions from a phone (answer a message, post a photo, update /now, toggle availability).

## 6. Security notes for the no-code direction

- Every new builder field is validated server-side against allow-lists (colours, fonts, enums, internal paths). Free text is rendered as text, never as HTML, except the Tiptap rich text, which is already sanitised by `backend/core/rich_text.py`.
- Custom links in navigation/CTAs accept only `https://`, `mailto:`, `tel:`, `https://wa.me/` and internal paths starting with `/`.
- Preview of drafts uses short-lived signed tokens. Draft data never enters the public cache.
- Setup wizard: one-time token, rate-limited, and disabled forever once a superuser exists.
- Uploaded logos and favicons go through the existing media pipeline (Pillow normalisation, Cloudinary, size and type checks). SVG upload stays disabled unless it is sanitised.
