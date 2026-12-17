# 08 — Admin Studio restructure

Goal: a Studio that feels like a modern website builder (calm, visual, fast). The owner should **see what they are changing** and **never get lost**.

## 1. New navigation (sidebar with icons, grouped)

Today: 11 flat text links (`components/admin/studio-shell.tsx:31-45`). Proposed:

```
[avatar] Adesina Olagunju ▾          ← workspace switcher / site menu (View site ↗, Copy URL)
  🔍 Search…  ⌘K
──────────────────────
🏠  Home (Dashboard)
📥  Inbox                     (3)
📊  Analytics
──────────────────────
ME
👤  Profile                     basics · portrait · bio · quick facts
📖  Story                       chapters · timeline · mission/vision/values · pillars
💬  Contact & social            channels + social profiles (file 04)
──────────────────────
CAREER
💼  Experience                  roles (grouped by organisation)
🎓  Education
🧠  Skills
🏅  Certifications
🏢  Organisations               logos, websites, de-duplication (merge tool)
📄  Résumé                      PDF settings, sections to include, preview
──────────────────────
WORK
🧩  Case studies
🛠  Services                    + process steps, pricing, FAQ
⭐  Testimonials                (new)
──────────────────────
PUBLISH
✍️  Insights                    articles
🏷  Topics & tags
🌍  Impact                      initiatives · programmes · resources
🎤  Speaking & media            talks · appearances · topics
📚  Library                     influences · books · quotes
🖼  Gallery                     albums · photos
🔗  Links page                  (new)
📝  Pages                       Now · Uses · Press kit · Privacy (simple rich-text pages)
──────────────────────
SITE
🎨  Appearance                  theme · fonts · style · logo (file 03)
🧱  Home page builder           sections, order, titles (file 09)
🧭  Navigation, header & footer
✏️  Site text                   every public label and button (file 09)
🔎  SEO & sharing               titles, descriptions, OG image, verification codes
↪️  Redirects
──────────────────────
🖼  Media library
⚙️  Settings                    account · security (2FA) · privacy · domain · backups/export
```

- Collapsible to icons only (with tooltips). The state is remembered.
- Groups collapse. The sections used most can be pinned to the top.
- Mobile: the sidebar becomes a drawer; a bottom bar shows Home · Inbox · ＋ New · Search · Menu.
- **Feature toggles:** a section the owner does not use (for example Speaking) can be hidden from both the Studio and the public site in **Settings ▸ Features**. This keeps the Studio simple for new owners.

## 2. Top bar

```
[≡]  Case studies / AiCE — African Institute…        [● Saved 2 s ago]  [👁 Preview] [View site ↗] [🔔] [◐] [avatar ▾]
```
- **Breadcrumb** title of the current screen.
- **Save state** indicator (Saved / Saving… / Unsaved changes / Error, retry).
- **Preview** opens the side-by-side live preview (§5).
- **Notifications** (new messages, scheduled posts going live, broken links found, certificates expiring).
- Theme toggle for the Studio itself (light/dark).
- Avatar menu: Account, Security, Sign out, Sign out everywhere. These are currently shown as text in the bar.

## 3. Dashboard ("Home")

```
┌ Good morning, Adesina ─────────────────────────────────────────── [View site ↗] ┐
│ ┌ Site status ───────────────┐ ┌ Profile strength ──────┐ ┌ This week ─────────┐│
│ │ ● Live  ade123.example     │ │  (◔ 78%)                │ │ 1,240 views ▲12%   ││
│ │ [site thumbnail]           │ │ Next: add 2 testimonials│ │ 4 messages         ││
│ │ Theme: Midnight Gold [Edit]│ │ [Improve →]             │ │ Top: /work/aice    ││
│ └────────────────────────────┘ └─────────────────────────┘ └────────────────────┘│
│ ┌ Needs attention (5) ────────────────────────────────────────────────────────┐ │
│ │ ⚠ 16 case-study sections are drafts — their case studies look empty [Publish all]│
│ │ ⚠ Experience page is failing to load (backend slow)            [Details]       │ │
│ │ ⚠ Article cover is too small (554 px; needs ≥ 1200 px)         [Replace]       │ │
│ │ ⚠ 6 duplicate organisations                                   [Review & merge] │ │
│ │ ℹ /now page not updated for 60 days                           [Update]         │ │
│ └──────────────────────────────────────────────────────────────────────────────┘ │
│ ┌ Quick create ─────────────────────────────────────────────────────────────────┐ │
│ │ [✍ Article] [🧩 Case study] [🏅 Certificate] [🖼 Photos] [⭐ Testimonial] [💼 Role] │ │
│ └──────────────────────────────────────────────────────────────────────────────┘ │
│ ┌ Content overview (cards with counts + mini status bars) ─────────────────────┐ │
│ │ Case studies 5 · Articles 3 · Certificates 18 · Skills 75 · Photos 2 …       │ │
│ └──────────────────────────────────────────────────────────────────────────────┘ │
│ ┌ Latest messages ───────────────┐ ┌ Recent activity ─────────────────────────┐ │
│ └────────────────────────────────┘ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────┘
```

- **Profile strength** score: a checklist with weights (portrait ✓, headline ✓, 3+ case studies ✓, testimonials ✗, résumé PDF ✗, OG image ✓, social links ✓, services pricing ✗ …). Each missing item links straight to the field.
- **Needs attention** is extended with the real problems found in this audit (draft children, slow pages, small images, duplicates, stale pages, broken external links checked weekly).

## 4. List screens (one shared pattern)

```
Case studies                                                    [+ New case study]
[Search…]  [Status ▾] [Category ▾] [Featured ▾]        [▦ Cards | ☰ Table]  [⇅ Sort]
┌──────────────┬──────────────┬──────────────┐
│ [cover]      │ [cover]      │ [cover]      │   cards: thumbnail, title, status chip
│ AiCE         │ Pan-African… │ AdeFinance   │   (● Live / ◐ Scheduled / ○ Draft),
│ ● Live ★ #1  │ ● Live ★ #2  │ ● Live       │   featured star, updated date,
│ ⋯            │ ⋯            │ ⋯            │   ⋯ menu: Edit, Duplicate, View, Unpublish, Delete
└──────────────┴──────────────┴──────────────┘
☐ Select all  → bulk: Publish · Unpublish · Feature · Delete
Drag cards to reorder (where order matters: featured, skills, services, links)
```
- **Empty state** with an illustration, a one-sentence explanation of what this content is for and where it appears on the site, and a big "Create your first …" button. Optionally "Import from LinkedIn PDF / JSON" (file 11).

## 5. Editor screens (one shared pattern)

```
← Case studies   AiCE — African Institute…   ● Live     [Preview ▸] [Save draft] [Publish ▾]
┌ Main (scrolls) ───────────────────────────────────┬ Side panel (sticky) ──────────────┐
│ ┌ Basics ────────────────────────────────────────┐│ Status   ● Live  [Unpublish]      │
│ │ Title, summary, role, type, dates               ││ Publish  16 Dec 2026, 18:05 [Edit]│
│ └────────────────────────────────────────────────┘│ Featured ☑  Order [1]              │
│ ┌ Story ─────────────────────────────────────────┐│ Cover    [image] [Change]         │
│ │ Sections (drag to reorder, each collapsible,   ││ Category [Backend ×][Frontend ×]  │
│ │ with its own status — or "inherit from parent")││ Links    Live ↗ · Repo ↗ [+ Add]  │
│ └────────────────────────────────────────────────┘│ ── SEO ──                         │
│ ┌ Results (metrics) ┐ ┌ Gallery (drag images) ┐   │ [Google result preview]           │
│ └───────────────────┘ └───────────────────────┘   │ [Social card preview]             │
│ ┌ Tech stack (skill picker) ┐                      │ ── Checks ──                      │
│ └───────────────────────────┘                      │ ✓ Cover ≥ 1200 px                 │
│                                                    │ ⚠ 2 sections are drafts           │
└────────────────────────────────────────────────────┴───────────────────────────────────┘
```

- **Grouped cards** instead of one long column (today's case-study form is about 2,000 px tall).
- **Side panel** for everything that is not the content itself: status, schedule, featured, cover, taxonomy, SEO preview, checks.
- **Child items inherit publication** by default (new `inherit` option). Publishing a case study publishes its sections, unless a section is explicitly kept private. This prevents the empty case-study pages (file 01 §3.5).
- **Autosave drafts** every few seconds into a draft field. "Publish" applies them. The revision/conflict system (`expected_revision`) is kept.
- **Live preview** toggle: the screen splits 50/50 with an iframe of the real public page using a signed preview token (the `admin/preview/[id]` route exists for articles; extend it to every content type).
- **Keyboard:** `Ctrl+S` save, `Ctrl+Enter` publish, `Esc` close dialogs, `Ctrl+K` palette.
- **Writing quality hints** (optional): length counters with ideal ranges (meta description 120–160 characters), a readability hint, and an image alt-text reminder.

## 6. Specific screen improvements

| Screen | Change |
|---|---|
| **Profile** | Split into Profile (basics, portrait, quick facts), Story (chapters, timeline, values), Contact & social. Portrait gets a crop/focal tool and an optional background remover (Cloudinary `e_background_removal` add-on, if the owner's plan allows; otherwise upload a PNG). |
| **Story ▸ Timeline** | Visual vertical timeline editor; add between items; category and icon per milestone; drag to reorder. Dates still sort automatically. |
| **Story ▸ Values** | One value per row with an icon picker (today, six values are in one text field joined by `·`). |
| **Experience** | Roles grouped under their organisation with its logo; "Add another role at this organisation". |
| **Organisations** | New screen: logo upload, website, **merge duplicates** tool (pick two, keep one, move all references). Needed now: 22 rows with about 6 duplicates. |
| **Skills** | Board view: groups as columns, skill chips draggable between groups; logo auto-filled from a built-in tech-logo set (Simple Icons has most technologies); "featured" star; usage counts ("used in 4 projects, 3 roles"). Today's A–Z headings remain available in list view. |
| **Certifications** | Card grid with the certificate thumbnail; bulk upload (drop 10 images, fill details in a table); expiry reminders. |
| **Insights editor** | Keep Tiptap. Add: slash commands (`/image`, `/quote`, `/code`, `/callout`), a cover image size check, an auto-generated cover option, a social preview, and focus mode. |
| **Gallery** | Drop many photos at once; the album is chosen in the upload dialog; EXIF date and location prefill (with a privacy prompt before publishing a location); grid with bulk edit. |
| **Services** | Deliverables as a list editor; pricing ("From", currency, "per project/hour/month", or "On request"); timeline; FAQ attach; icon picker. |
| **Inbox** | Two-pane mail layout (list + message); quick replies via `mailto:` with a template; labels (Lead, Job, Press, Spam); convert a message into a testimonial request; WhatsApp reply button when the sender left a phone number (new optional field). |
| **Media library** | Grid with filters (unused, used in, type), usage list per asset, replace-file-keep-references, alt-text completeness. |
| **Settings** | Tabs: Account · Security (2FA, sessions list) · Privacy & analytics · Domain & URLs · Features on/off · Backup & export · Danger zone. |

## 7. Studio look and feel

- Neutral UI (zinc/slate greys) with the **owner's accent** on primary buttons and the active nav item, so the Studio feels "theirs" without being affected by bad public palettes.
- Light and dark Studio themes.
- 14 px UI text, 8 px spacing grid, cards with 12 px radius, subtle borders, sticky headers.
- Friendly microcopy: "Your case study is live 🎉 View it" instead of technical messages.
- Consistent toasts (already built; see `report/70-current-state-audit/21-studio-loading-states-and-toast.md`), with undo for deletes where safe (soft delete for 10 seconds before the real delete call).
