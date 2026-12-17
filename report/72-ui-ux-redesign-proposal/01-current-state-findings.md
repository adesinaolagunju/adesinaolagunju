# 01 — Current state: what the site and Studio look like today

- Date: 16 December 2026
- Method: read the code (`frontend/components/public`, `frontend/components/admin`, `frontend/app/globals.css`, `backend/core/models.py`, the views), read every table in the development database (read-only: `SET TRANSACTION READ ONLY`, no writes), and took full-page screenshots of every public page at 1440 px and 390 px.
- Screenshots: `assets/before/<page>-desktop.png` and `assets/before/<page>-mobile.png` in this folder.
- Studio screenshots were not retaken, because no sign-in credentials were used. The Studio findings come from the code and from the fixture screenshots in `report/70-current-state-audit/assets/phase-6a` and `phase-6b`.

---

## 1. What is in the database (summary)

| Area | Rows | Notes |
|---|---|---|
| Profile (`SiteProfile`) | 6 | 1 real profile (`ade123`, published). **5 leftover debug profiles** (`dbg1`, `dbg2`, `dbg-date`, `dbg-date2`, `dbg-date3`, all drafts). |
| Site settings | 1 | Email, WhatsApp and location are filled and shown. Résumé download is off. |
| Social links | 6 | LinkedIn, GitHub, X, Instagram, TikTok, Facebook. The only data stored is a free-text **label** and a URL, so nothing tells the site which platform a link is. |
| Identity sections | 28 | 6 story chapters, 15 timeline milestones, mission, vision, philosophy, one "value" row (six values in one line, separated by `·`), 3 pillars. |
| Organisations | 22 | **Duplicates.** Rows 1–7 are older entries with the role in the name, for example "SabiWay — Backend Developer". Rows 8–22 are cleaner versions (AiCE appears twice, ALX three times, SabiWay twice). |
| Experience / Education | 5 / 2 | Good summaries. Education row 2 is "Skill — Frontend and Backend specialisations", which is really a programme, not a degree. |
| Skill groups / Skills | 16 / 75 | One group is called "Technologies" (left over from the technologies → skills migration). No skill is marked featured. |
| Credentials | 18 | All verified, all with certificate images. This is the strongest data set in the database. |
| Case studies (`Project`) | 5 | Good summaries, roles and covers. **All 16 case-study sections are still `draft`**, and the `problem`/`solution`/`architecture`/`outcomes`/`lessons` fields are empty. The public case-study page therefore has an empty body (see §3.5). No metrics or extra images. |
| Articles | 3 | Rich text, reading time, headings. One cover image (554 × 554 px, shown at about 750 px wide, so it looks blurry). |
| Gallery | 1 album, 2 photos | One photo is called "HDR". The other is a quote image with the typo "Qoute" in its caption. |
| Initiatives / Programmes | 2 / 2 | No images, no metrics, no links on most. |
| Teaching resources, speaking, media appearances | 0 / 0 / 0 | The public page still shows these headings with "Nothing published here yet". |
| Influences | 8 | No portraits, no links. Two have a book title. |
| Services | 2 | Deliverables are stored as one line separated by `·`, so they render as one paragraph instead of a list. |
| Enquiry types | 6 | Editable list (new migration 0041, not committed yet). |
| Contact messages | 0 | |
| Media assets | 28 | All public and ready. |

**What the data shows overall:** the owner has entered a lot of real, high-quality material (life story, timeline, 18 verified certificates, 5 products, 3 essays). The current design does not make the most of it: most of it appears as long stacked text with little hierarchy, few images and no visual rhythm.

---

## 2. Global problems (every public page)

| # | Problem | Evidence |
|---|---|---|
| G1 | **Footer social links are plain underlined words** ("LinkedIn", "GitHub", "X" …) instead of recognisable icon buttons. The email address is a long underlined text link. WhatsApp is not in the footer at all. | `components/public/shell.tsx:33-38`; every `*-desktop.png` |
| G2 | **The footer is a long single column of 12 underlined links** (Home … RSS). On mobile it is about 1,000 px of underlined text. There is no grouping, no "back to top" and no call to action. | `home-mobile.png` |
| G3 | **The header is a plain text wordmark plus text links.** There is no logo or monogram, no "Let's talk" button, the search is a bordered text button, and the mobile menu is a text "Menu" button. | `shell.tsx`, `navigation.tsx` |
| G4 | **The colours, fonts and layout are hard-coded** in `app/globals.css` (`--navy #14213d`, `--green #167d4b`, `--gold #e5b45a`). Changing the brand needs a code change and a redeploy. There is no dark mode (`colorScheme: "light"` is fixed in `app/layout.tsx`). | `globals.css:5-40`, `layout.tsx:43-46` |
| G5 | **Section titles and button texts are hard-coded in English in the components**, for example "What guides the work", "Selected work", "The journey so far", "Explore my work", "Work with me", "How I work". The owner cannot change them. | `components/public/homepage.tsx:39-116`, `services-pages.tsx` |
| G6 | **Three different heading fonts appear on the same page** (Montserrat, Playfair Display, Inter at heading sizes), with no clear rule. For example, Services uses Playfair for the H1 and body text, and Montserrat for H2. | `services-desktop.png`, `insights-desktop.png` |
| G7 | **Links are almost all underlined green text.** Calls to action, filters, breadcrumbs, tags and "Read the case study" all look the same, so nothing stands out. | all screenshots |
| G8 | **Empty sections are shown to visitors** ("Speaking — Nothing published here yet", "Media appearances — Nothing published here yet"). | `initiatives-desktop.png` |
| G9 | **There are few images and no icons.** Pillars, values, services, initiatives and influences are text-only cards. | all screenshots |
| G10 | **No motion or depth.** There are no hover states on cards, no reveal on scroll and no image zoom. The site feels like a document, not a personal brand. | all screenshots |

---

## 3. Page-by-page findings

### 3.1 Home (`home-desktop.png`, `home-mobile.png`)
- Good: a navy hero with the portrait, the brand statement with a gold rule, and a closing call to action.
- The highlights strip below the hero is small grey text separated by thin lines. It reads like a footnote, not as proof.
- "What guides the work" (the pillars) is three plain text columns with no icon or card.
- "Selected work" alternates image left/right, and the images are cropped screenshots with cut-off text, which looks unfinished.
- "The journey so far" prints the first paragraph of Chapter 1 plus three milestones. That does not summarise the journey.
- "Latest insights" shows only one article in a half-width column, with no image.
- "Teaching and initiatives" is four stacked text blocks.
- Missing entirely: skills/stack, certifications (the strongest data), services, testimonials, the organisations worked with, the gallery, contact channels.

### 3.2 About (`about-desktop.png`, 7,330 px tall; mobile 11,376 px)
- Six long chapters, each a dense wall of text, followed by a timeline of 15 rows that all look the same, then philosophy, pillars and influences.
- There is no pull quote, image, chapter navigation with progress, or year marker on the chapters.
- Influences are eight full-width boxes with one line each, with no portrait or book cover.
- The left "Contents" rail is good, but it disappears on mobile.

### 3.3 Experience (`experience-desktop.png`) — **currently broken**
- The page always shows **"This page is temporarily unavailable."**
- Cause, measured: the backend endpoint `/api/v1/public/career/<slug>` runs **140 database queries** (50 for organisations, 42 for skills, 25 for media usages, 17 for the profile). The remote database takes about 220 ms per query, so the response takes **31–34 seconds**. The frontend's public timeout (10 s by default, `PUBLIC_UPSTREAM_TIMEOUT_MS`) is far shorter, so it gives up. (Corrected in R0: an earlier draft said 3 s.) This is an N+1 query problem in `PublicCareerView`. See `13-quality-and-performance-prerequisites.md`.
- As a result, the 18 verified certificates, 75 skills and 5 roles are currently invisible to visitors.

### 3.4 Work list (`work-desktop.png`)
- Two filter rows ("Category" and "Technology", with 30+ text chips) sit above the list. They are heavy for only 5 projects.
- Each card lists 10–20 technologies as small grey text separated by slashes.
- "Dates withheld" is shown in grey on three projects. That is a technical message, not something a visitor needs to see.
- The project category line ("Backend · Delivery · Design · Education · Frontend · Soft Skills") is long and generic.

### 3.5 Case study (`work-aice-desktop.png`)
- Below the cover image, **the left (main) column is empty.** All sections are drafts and the problem/solution fields are empty, so only the right sidebar has content.
- A visitor sees a large screenshot, then a blank area, then "Related work". The best story (AiCE) is therefore told by the sidebar only.
- There are no metrics, image gallery or quotes.

### 3.6 Services (`services-desktop.png`)
- Each service is a long vertical block: description, deliverables as one paragraph with `·`, about 40 technologies, then a list of related case studies with thumbnails.
- "How I work" is five words in a list (Enquiry, Scoping call …) with no explanation.
- There are no prices or "from" rates, no timeline, no FAQ and no availability badge.

### 3.7 Insights list (`insights-desktop.png`)
- The featured article image (a map, 554 px) is stretched to about 750 px and is blurry.
- There are two filter rows plus a duplicated row of topic links.
- The other articles have no images.

### 3.8 Article (`article-desktop.png`)
- Good: the reading width, table of contents and copy link.
- "By adesina-olagunju" shows the **username**, not the display name (also in the author box).
- There is no cover image at the top, no share buttons (only "Copy link"), no reading progress indicator that is easy to see, and no "next article".

### 3.9 Gallery (`gallery-desktop.png`) — **visible bug**
- The image lightbox (`<dialog class="gallery-dialog">`) is **always visible under the grid** even when it is closed. The rule at `globals.css:606` sets `display: grid` on `.gallery-dialog`, which overrides the browser's hidden state for a closed `<dialog>`. The fix is `.gallery-dialog:not([open]) { display: none; }`, or applying the grid only to `[open]`.
- The album heading "Education — 1 photo" sits above the filters, and the filters are native selects.

### 3.10 Initiatives (`initiatives-desktop.png`)
- Two text cards, two teaching cards, then two empty sections.
- No logos, images, stats (learners taught, certificates issued) or links on most cards.

### 3.11 Contact (`contact-desktop.png`)
- A plain form and "Other ways to connect" as **underlined text links** (email, "WhatsApp", LinkedIn …). These should be large icon buttons, for example a green WhatsApp button with its icon.
- There is no response-time promise, availability status, booking link (Calendly or similar) or FAQ.

---

## 4. Studio (admin) findings

From the code (`components/admin/*`) and the fixture screenshots in `report/70-current-state-audit/assets/phase-6b/`:

| # | Problem |
|---|---|
| S1 | **The sidebar is a plain list of 11 text links** with no icons. "Collapse navigation" is a two-line text button. There is no workspace identity (avatar, site name, "View site" link). |
| S2 | **The top bar shows "Admin Studio", the username and two sign-out links as text.** It has no search, no "View site" button, no notifications and no theme toggle. |
| S3 | **Forms are long single columns of full-width inputs** (see `work-editor.png`: about 2,000 px tall for a new case study). There is no grouping into cards, no side panel for status/SEO/cover, and no live preview next to the form. |
| S4 | **No appearance controls.** There is nowhere to change colours, fonts, logo, favicon, header/footer style, homepage section order or section titles. |
| S5 | **Social links: free-text "Label" plus URL** (`profile-page.tsx:346-349`). There is no platform picker, icon or validation that the URL matches the platform, and no drag-to-reorder. |
| S6 | **The Profile page mixes many unrelated things** on one screen: basics, story chapters, milestones, values, pillars, influences, social links, and contact and display. |
| S7 | **The Dashboard is text lists** ("Needs attention", "Quick actions", "Latest messages"). There are no visual stats (views, messages, content counts), no profile-completeness score and no site preview thumbnail. |
| S8 | **Lists are plain tables or rows.** There are no thumbnails, status colour chips, bulk actions or card/grid toggle for visual content (work, gallery, credentials). |
| S9 | **No onboarding.** A new owner sees empty screens with no step-by-step setup. Some site behaviour still depends on server environment variables (`SITE_PROFILE_SLUG`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_SITE_URL`). That blocks the "no code needed" goal. |
| S10 | **Child items need separate publishing**, for example case-study sections. The owner published the 5 case studies, but all 16 sections stayed as drafts, so nothing shows. The Studio does not warn about this clearly enough. |

---

## 5. What is already good and should be kept

- A strong, safe backend: superuser-only Studio, sanitised rich text, publication gates, CSRF, audit trail and Cloudinary media with alt text.
- Server-rendered pages with good SEO (structured data, sitemaps, feeds, OG images, `llms.txt`).
- Brand tokens are already CSS variables. That makes a database-driven theme straightforward (`03-theme-and-brand-color-system.md`).
- Accessibility basics: skip link, focus trap in the menu, 44 px touch targets and a reduced-motion rule.
- The content model is broad (identity, career, portfolio, writing, gallery, initiatives, influences, services). Most of the redesign is **presentation plus a few new tables**, not a rewrite.
