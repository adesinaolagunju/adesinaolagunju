# 06 — Public page designs (page by page)

Wireframes are schematic. **Every heading, button label and intro text shown here is editable in the Studio** (file 09, "Page copy"). Defaults ship in English.

---

## 1. Home

The home page becomes a **section builder**: an ordered list of blocks that the owner turns on or off, reorders and renames (file 09). Proposed default order:

```
① HERO (layout from Appearance: split / centred / full-bleed / minimal)
   ┌─────────────────────────────────────────────┬───────────────────────┐
   │ ● Available for projects                      │                       │
   │ Hi, I'm Adesina 👋                             │   [portrait, cut-out  │
   │ Software Engineer, Educator &                 │    or duotone, with   │
   │ Pan-African Thinker                           │    a floating badge:  │
   │ ─ Liberating African minds.                   │    "18 verified       │
   │ ─ Building African technology.                │     certificates"]    │
   │ ─ Shaping Africa's future.                    │                       │
   │ [Explore my work →]  [Let's talk]             │                       │
   │ (in)(gh)(𝕏)(ig)  ·  📍 Ede, Nigeria            │                       │
   └─────────────────────────────────────────────┴───────────────────────┘
   Optional: a rotating word in the headline ("I build [products|communities|ideas]").

② "I'M HERE FOR…" QUICK PATHS  (4 cards with icons)
   [💼 Hiring? → Résumé]  [🚀 Need a product? → Services]  [🎓 Want to learn? → Impact]  [🎤 Event or press? → Speaking]

③ STATS BAND  (count-up numbers, each one owner-entered + "verified" toggle)
   5 products shipped · 18 certificates · 250+ learners in community · 3 years building

④ LOGO WALL  "Organisations I've worked or learned with"
   (logos from CareerOrganization.logo; grayscale → colour on hover)

⑤ PILLARS  (3 cards with icon, title, text, link to a related page)

⑥ FEATURED WORK  (bento grid: 1 large + 2 small; image in a device frame; title,
   one-line outcome, 3 key technologies as chips, "View case study →")

⑦ SERVICES PREVIEW  (2–4 cards: icon, name, one line, "from" price optional, CTA)

⑧ SKILLS & STACK  (logo chips of featured skills, grouped: Frontend / Backend / Mobile / Data / Cloud)

⑨ JOURNEY  (horizontal scrolling timeline of 6–8 key milestones with year badges;
   "Read my full story →")

⑩ CERTIFICATIONS CAROUSEL  (certificate thumbnails, issuer logo, ✓ Verified badge)

⑪ TESTIMONIALS  (new content type: quote, name, role, company, photo, LinkedIn link)

⑫ LATEST INSIGHTS  (3 cards with cover images; category chip; reading time)

⑬ IMPACT  (initiatives with images and numbers: "AiCE — 3 certified graduates, 18-week programme")

⑭ GALLERY STRIP  (6 photos, masonry, opens the lightbox)

⑮ CLOSING CTA  (full-width band in the primary colour + pattern: invitation text + 2 buttons
   + WhatsApp icon button)
```

Rules:
- A block with no published content is hidden (for example, Testimonials until the owner adds one).
- Each block has a **variant** (for example, Featured work: bento / carousel / list) and an optional custom title and intro.
- Maximum 8–10 blocks recommended. The Studio warns above 12.

## 2. About

```
HERO: portrait (large) + name + "My story in one paragraph" (bio) + quick facts card:
      📍 Based in · 🎓 Studied · 💼 Now · 🗣 Languages · ❤ Interests
─────────────────────────────────────────────────────────────────────
STICKY SIDE INDEX (desktop) / TOP CHIP BAR (mobile):
   Story · Timeline · Mission & vision · Values · Pillars · Influences · Fun facts
─────────────────────────────────────────────────────────────────────
STORY: each chapter as a "chapter card":
   CHAPTER 1 · 2005–2013  (year range, NEW fields on chapters)
   Curiosity and my first computers
   [optional chapter image]  first 2 paragraphs … [Continue reading ▾]
   Pull quote (NEW optional field on chapters) shown in large serif
TIMELINE: vertical line with year bubbles; each milestone has an optional icon/category
   (education · career · founding · award · personal), image and link. Filter chips by category.
MISSION & VISION: two big statement cards side by side (primary background)
VALUES: icon grid. Each value as its own row (today all six values are in one row joined by ·;
   the Studio should store one value per row, with an icon picker)
PILLARS: 3 cards (shared with home)
INFLUENCES → "People who shaped my thinking": portrait circles + name + one line + book chip
   (NEW: image and link fields on Influence)
FUN FACTS / BEYOND WORK (NEW, optional): hobbies, favourite books, languages spoken
CTA band
```

## 3. Résumé (today's Experience)

```
HERO: name · headline · [⬇ Download PDF] [🖨 Print] [Copy link]
      Availability pill · Location · Open to: Remote / Hybrid / Relocation (NEW fields)
TABS or SECTIONS: Experience · Education · Skills · Certifications · Languages · Awards · Volunteering
EXPERIENCE: timeline cards: company logo · role · type chip · dates · location
      · summary · highlights as bullet list · skills used as chips · "Related case study →"
      Group several roles at the same organisation under one logo (like a professional network profile)
EDUCATION: same card style, with institution logo
SKILLS: proficiency-free (no fake percentage bars). Grouped logo chips; featured skills larger;
      "Years used" or "Used in N projects" computed from relations (computed, honest)
CERTIFICATIONS: filterable grid of certificate thumbnails (already built: certificate-gallery.tsx),
      restyled as cards with issuer logo, date, ✓ Verified, "View credential ↗"
PRINT STYLESHEET: one-column, black on white, no nav/footer, QR code linking to the site
```

## 4. Work (case studies)

```
HERO: "Selected work" + intro + stats (5 projects · 3 live · 2 open source)
FILTERS: ONE row of chips (category) + a "Technology ▾" dropdown with search (not 30 chips)
      + view toggle [▦ grid | ☰ list]
GRID: cards with image in a browser/phone frame (frame chosen by project type:
      website/web app → browser, mobile app → phone), title, one-line summary,
      outcome badge ("Launched Aug 2026"), 3 tech chips (+N), work-type chip
      Hover: image scrolls slowly (long screenshots) or lifts
```
- Hide "Dates withheld". If no date, show nothing.

## 5. Case study

```
HERO: title · summary · [Visit live site ↗] [View code ↗]
      cover in a device frame, full width
FACTS BAR: Role · Type · Timeline · Team · Platform · Status (Live / Archived)
TABLE OF CONTENTS (sticky, desktop)
SECTIONS (from ProjectSection): Problem → Solution → Architecture → Decisions → Results → Lessons
   Each section: optional image or diagram, optional callout
RESULTS: big-number cards (ProjectMetric) with "evidence" tooltips
GALLERY: screenshots carousel + lightbox (ProjectMedia)
TECH STACK: grouped logo chips
TESTIMONIAL (optional, linked)
NEXT / PREVIOUS project navigation (large image cards)
CTA: "Need something similar?" + WhatsApp + form
```
- **Studio fix needed:** publishing a case study should offer "Publish all its sections too" (today all 16 sections are drafts, so the main column is empty; file 01 §3.5).

## 6. Services

```
HERO: "How I can help" + intro + availability pill + [Book a call]
SERVICE CARDS (2–3 per row): icon · name · short description · deliverables as ✓ checklist ·
      "From ₦/$ …" or "Price on request" (NEW) · typical timeline (NEW) · [Start this project]
      (pre-selects the enquiry type in the contact form — already supported by enquiry_type)
PROCESS: 5 numbered steps with icon + one sentence each (NEW: ProcessStep rows, editable)
RELATED WORK: 3 case-study cards
TESTIMONIALS: filtered to service clients
FAQ: accordion (NEW: FAQ rows, can be attached to Services, Contact or Speaking)
CTA band
```
- Deliverables: one per line in the Studio and rendered as a list. Today they are one paragraph with `·`.
- Skills under each service: show max 8 logo chips plus "+N more", not about 40 words.

## 7. Insights (articles)

```
HERO: title + intro + search field
FEATURED: one large card (cover, category, title, excerpt, author avatar, date, read time)
CATEGORY CHIPS (one row, scrollable) — tags move to a "More filters" drawer
GRID: 3-column cards with cover images (auto-generated branded cover when none:
      category colour + title, like the OG images already generated in app/og/)
```

## 8. Article

```
Reading progress bar (top)
HERO: category chip · title · subtitle · author (avatar + DISPLAY NAME, not username) · date · read time
      cover image (only when sharp enough: warn in Studio when the image width < 1200 px)
BODY: 680–720 px column; side table of contents (desktop) / collapsible (mobile)
      Callouts, pull quotes, code blocks (highlight.js already a dependency), image captions
SHARE: X · LinkedIn · WhatsApp · Facebook · Copy link (sticky on the side on desktop)
AUTHOR CARD: portrait · name · headline · social icons · [More about me]
REFERENCES (already modelled)
NEXT ARTICLE (large) + 3 related
```

## 9. Impact (initiatives, programmes, teaching)

```
HERO: mission line + impact numbers (learners, cohorts, certificates issued, hours taught)
INITIATIVES: large cards with logo/cover, stage chip (Active/Experiment/Future), description,
      metric, [Visit ↗]
PROGRAMMES: cards with duration, start date, topics as chips, certificate badges, "Apply/Join" link
TEACHING RESOURCES: list with file type icons and download
SPEAKING + MEDIA (if any) → link to /speaking
Hide any empty group (today shows "Nothing published here yet")
```

## 10. Speaking (new page, uses SpeakingEvent + MediaAppearance which already exist)

- Upcoming and past talks (date, event, city/online, slides link, video embed); media appearances with outlet logos; topics I speak on (NEW `SpeakingTopic`); a downloadable speaker bio; an "Invite me to speak" form that pre-selects the "Teaching or speaking" enquiry type.

## 11. Gallery

- Masonry grid with album chips at the top; album covers as cards.
- **Fix the always-visible lightbox** (file 13). The lightbox gets swipe gestures, keyboard arrows, a caption/story panel, the location and date, and a share button.
- Optional "Featured" row at the top.

## 12. Library (new): books, influences, quotes

- Book cards with covers (`Book` model, or extend `Influence` with type = person / book / quote).
- Quote of the week (today stored as a gallery image; better as text with attribution, so it is searchable and accessible).

## 13. Contact

```
HERO: "Let's talk" + promise: "I reply within 24 hours" (editable) + availability pill + local time
CHANNEL CARDS (large icon buttons):
  🟢 WhatsApp — fastest     ✉ Email     📅 Book a 30-min call (Calendly/Cal.com embed or link)
  (in) LinkedIn             📍 Location
FORM (2-column on desktop): name, email, enquiry type (as selectable chips with icons, not a
  select), budget range (optional, NEW), timeline (optional, NEW), subject, message,
  consent → success screen with confetti-free friendly confirmation + "what happens next"
FAQ accordion
```

## 14. Links (new: link-in-bio)

- Mobile-first, centred: avatar, name, headline, then big rounded buttons (latest article, featured project, book a call, WhatsApp, résumé), then the social icon row.
- Each button is a `LinkPageItem` row (title, URL, icon, optional "highlight", schedule start/end). Click counts come from the first-party analytics.

## 15. Now and Uses (new, small)

- **/now:** one rich-text page with a "last updated" date, for example "What I'm focused on in December 2026". The Studio reminds the owner when it is older than 60 days.
- **/uses:** grouped list (Hardware / Editor / Terminal / Apps / Desk) with optional links and images.

## 16. Press kit (new)

- Short bio (50 words), medium bio (150 words), long bio; headshots to download in several sizes; logo files; fact sheet; contact for press. Each bio has a "Copy" button.

---

## Mobile-specific rules (all pages)

- No horizontal scrolling except intentional carousels (with snap points and visible next-card edges).
- Filters collapse into a bottom-sheet "Filters (2)" button.
- Sticky bottom action on detail pages (for example "Chat on WhatsApp" / "Start a project").
- Body text 16–18 px; tap targets ≥ 44 px; headings never exceed 3 lines (fluid `clamp`).
