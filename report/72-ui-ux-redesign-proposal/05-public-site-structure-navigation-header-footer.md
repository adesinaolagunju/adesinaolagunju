# 05 — Public site structure, navigation, header and footer

## 1. Proposed site map

Pages marked **(new)** do not exist today. Every page can be switched on or off, renamed and reordered in **Studio ▸ Site ▸ Navigation**. Pages with no published content hide themselves.

```
/                       Home (section builder, file 09)
/about                  About: story, timeline, values, pillars, influences
/resume                 Résumé (rename of /experience; keep /experience as a 301 redirect)
                          roles · education · skills · certifications · languages · awards · download PDF
/work                   Case studies (grid)
/work/[slug]            Case study
/services               Services + process + pricing guide + FAQ + testimonials
/insights               Articles (writing)
/insights/[slug]        Article
/topics/[slug], /tags/[slug]
/impact (new name)      Initiatives, programmes, teaching resources (rename of /initiatives, 301)
/speaking (new)         Talks, workshops, podcasts, media appearances + "invite me" form
/gallery                Albums and photos
/gallery/albums/[slug]
/gallery/[slug]
/library (new)          Reading list and influences: books, people, quotes
/now (new)              What I'm doing now (short, dated page)
/uses (new)             Tools, hardware and software I use (developer-friendly page)
/links (new)            Link-in-bio page: big buttons + social icons, for Instagram and TikTok bios
/press (new)            Press kit: short/long bio, photos to download, logo, fact sheet
/contact                Contact channels + form + booking + FAQ
/search                 Search (also ⌘K palette)
/privacy                Privacy
```

Optional page names the owner can choose for the same page type, for example: "Résumé" / "Experience" / "Career"; "Insights" / "Writing" / "Blog" / "Essays"; "Impact" / "Initiatives" / "Community". The URL slug can be fixed (safer for SEO) while the label changes. Alternatively the slug can change too, with an automatic 301 redirect from the old slug.

## 2. Header

### Desktop (≥ 1024 px)
```
┌─────────────────────────────────────────────────────────────────────────────┐
│ [logo/monogram] Adesina Olagunju   About  Work  Services  Insights  More ▾   │
│                                              [🔍 ⌘K] [◐] [Let's talk →]       │
└─────────────────────────────────────────────────────────────────────────────┘
```
- **Logo or monogram** (from Appearance) plus the name. On scroll, the header shrinks, becomes glass/solid (per Appearance) and shows a thin reading-progress bar on articles.
- **At most 5 top-level links.** The rest go under **"More ▾"**, a small mega-menu with icons and one-line descriptions (Impact, Speaking, Gallery, Library, Now, Uses).
- **Search** is an icon button with a `⌘K` hint that opens the command palette.
- **Theme toggle** (◐), only if Appearance mode = "visitor can toggle".
- **Primary CTA button** ("Let's talk", "Hire me", "Book a call" — label and target editable). Its colour is the accent.
- An **availability pill** (optional): "● Available for projects" / "● Booked until March", set in the Studio.

### Mobile (< 1024 px)
- Logo, a CTA icon button and a **hamburger icon** (not the word "Menu").
- The menu opens as a **full-screen sheet**: large links with icons, the social icon row at the bottom, the theme toggle, and the CTA. Focus trapping and Escape are already implemented; keep them.
- Optional **bottom tab bar** on mobile (Home · Work · Insights · Contact), set in Appearance.

## 3. Footer (redesign of the part the owner disliked)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  ── Let's build something meaningful together. ──      [Start a project →]    │  ← CTA band (editable text)
├──────────────────────────────────────────────────────────────────────────────┤
│ [logo] Adesina Olagunju          EXPLORE        RESOURCES        CONNECT      │
│ Software Engineer · Educator     About          Résumé (PDF)     ✉ Email      │
│ ● Available for projects         Work           Press kit        🟢 WhatsApp   │
│ 📍 Ede, Nigeria · 14:32 WAT      Services       RSS feed         📅 Book a call│
│                                   Insights       Privacy                       │
│ (in)(gh)(𝕏)(ig)(tt)(fb)(yt)       Impact         Now / Uses                    │
│  ↑ round icon buttons                                                         │
├──────────────────────────────────────────────────────────────────────────────┤
│ © 2026 Adesina Olagunju · Built with ♥ in Africa        [↑ Back to top]       │
└──────────────────────────────────────────────────────────────────────────────┘
```

- **Social channels as icon buttons** (file 04), not words.
- Navigation in **titled columns** (Explore / Resources / Connect). On mobile the columns become **accordions** so the footer is about 400 px tall instead of about 1,000 px.
- **Local time** (optional), from the owner's time zone. Useful for international clients.
- **CTA band** above the footer, with editable text and button. Today this exists only on the home page and case studies; it becomes a reusable, page-aware block (for example, hidden on /contact).
- A small **"Back to top"** button.
- Optional **newsletter mini-form**. The newsletter system was removed in phase 1 (`report/70-current-state-audit/02-phase-1-newsletter-removal.md`). Only re-add it as a simple "subscribe via Substack/Buttondown link" channel, not the old 13-table system.
- Every footer text ("Built with ♥ in Africa", column titles, CTA text) is editable in **Studio ▸ Site ▸ Header & footer**.

## 4. Page templates (shared building blocks)

| Template | Used by | Structure |
|---|---|---|
| **Page hero** | every list page | eyebrow · title · intro · optional image/pattern · optional stats row |
| **Listing** | Work, Insights, Gallery, Library, Speaking | filter chips (collapsible) · grid/list toggle · cards · "Load more" |
| **Detail – story** | Case study, Article, Initiative | hero · facts bar · body with side table of contents · gallery · related · CTA |
| **Detail – profile** | About, Résumé | side index · sections · timeline |
| **Utility** | Contact, Links, Now, Uses, Press, Privacy | simple centred layout |

## 5. Global UX features

- **Command palette** (`⌘/Ctrl + K`): search pages, articles, projects, skills, certificates; quick actions ("Copy email", "Open WhatsApp", "Download résumé", "Switch theme").
- **Breadcrumbs** on detail pages only (not on list pages, where they are noise today).
- **View transitions** between list and detail pages (the card image morphs into the hero image).
- **Skeleton loading** instead of "temporarily unavailable" text. When the backend is slow, show the cached version (already cached with `use cache`), never a blank error for a page that has been seen before.
- **Friendly 404** with search and suggested pages.
- **Cookie-free analytics** (current first-party beacon; keep it).
- **Language switcher** (future): every editable text field could later get translations (`SiteCopy` per locale, file 12).

## 6. Redirects to add when renaming

| Old | New | Type |
|---|---|---|
| `/experience` | `/resume` | 301 (only if the owner picks the new name) |
| `/initiatives` | `/impact` | 301 (same condition) |
| old article or project slugs | new slugs | 301, using the existing `ProfileSlug`-style history pattern extended to articles and projects (today slug changes break links; see the audit, file 70/01 §1) |

Redirects should be stored in the database (`Redirect` table, file 12) and applied in a Next.js `proxy.ts` (Next 16's name for middleware; check `node_modules/next/dist/docs` before implementing, as `frontend/AGENTS.md` requires) or in `next.config.ts` `redirects()` generated at build time.
