# 09 — Site builder: homepage sections, navigation and all public text in the database

The owner wants "almost all the data saved in the database, so that anyone who has the app can create a brand web app without writing code". Today the **content** is in the database, but the **structure and wording** of the site are in code:

- Homepage section order and titles are hard-coded (`components/public/homepage.tsx`: "What guides the work", "Selected work", "The journey so far", "Latest insights", "Teaching and initiatives", the buttons "Explore my work", "Read my insights", "Work with me").
- Navigation order and labels are hard-coded (`lib/public-site.ts:6-20`, `HEADER_KEYS`, `FOOTER_EXTRA_KEYS`).
- Page intros are hard-coded ("Essays and notes", "Selected case studies", "Services currently offered. Pick one to start an enquiry.", "How I work" + 5 steps, "Send a message using the form below.").
- Some settings come from environment variables (file 11).

This file proposes four database-driven builders.

---

## 1. Home page builder

### Model
```python
class HomeSection(Timestamped):
    class Kind(models.TextChoices):
        HERO = 'hero'; QUICK_PATHS = 'quick_paths'; STATS = 'stats'; LOGOS = 'logos'
        PILLARS = 'pillars'; FEATURED_WORK = 'featured_work'; SERVICES = 'services'
        SKILLS = 'skills'; JOURNEY = 'journey'; CERTIFICATIONS = 'certifications'
        TESTIMONIALS = 'testimonials'; INSIGHTS = 'insights'; IMPACT = 'impact'
        GALLERY = 'gallery'; SPEAKING = 'speaking'; LIBRARY = 'library'
        RICH_TEXT = 'rich_text'; VIDEO = 'video'; CTA = 'cta'; FAQ = 'faq'
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='home_sections')
    kind = models.CharField(max_length=20, choices=Kind.choices)
    enabled = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)
    eyebrow = models.CharField(max_length=60, blank=True)
    title = models.CharField(max_length=120, blank=True)        # blank = default title for the kind
    intro = models.TextField(blank=True, max_length=400)
    variant = models.CharField(max_length=20, blank=True)       # e.g. 'bento' | 'carousel' | 'list'
    background = models.CharField(max_length=12, default='plain')  # plain | tinted | primary | pattern
    limit = models.PositiveSmallIntegerField(null=True, blank=True)  # how many items to show
    cta_label = models.CharField(max_length=40, blank=True)
    cta_href = models.CharField(max_length=300, blank=True)     # internal path or https URL, validated
    settings = models.JSONField(default=dict, blank=True)       # kind-specific, validated per kind
```
`RICH_TEXT`, `VIDEO`, `CTA` and `FAQ` may appear more than once; the others only once.

### Studio screen
```
Home page builder                                           [Preview] [Publish layout]
┌ Sections ──────────────────────────────┐ ┌ Live preview ───────────────────────┐
│ ⋮⋮ 👁 Hero                 [Split ▾] ✎ │ │                                      │
│ ⋮⋮ 👁 Quick paths                     ✎ │ │  (page re-renders as you drag)       │
│ ⋮⋮ 👁 Stats                           ✎ │ │                                      │
│ ⋮⋮ 🚫 Logo wall   (needs logos)        ✎ │ │                                      │
│ ⋮⋮ 👁 Featured work       [Bento ▾]   ✎ │ │                                      │
│ ⋮⋮ 👁 Latest insights  show [3]       ✎ │ │                                      │
│ ⋮⋮ 🚫 Testimonials  (none published)   ✎ │ │                                      │
│ [+ Add section ▾]                       │ │                                      │
└─────────────────────────────────────────┘ └──────────────────────────────────────┘
```
- 👁 toggles visibility; ⋮⋮ drags; ✎ opens the section settings (title, intro, variant, background, limit, CTA).
- Sections with no content show "(none published)" and are skipped on the public site.
- **Layout presets:** "Developer portfolio", "Consultant", "Writer", "Educator", "Creative". Each sets an order and variants in one click.

## 2. Navigation, header and footer builder

```python
class NavigationItem(Timestamped):
    profile = models.ForeignKey(SiteProfile, ...)
    location = models.CharField(max_length=12)   # header | more | footer_explore | footer_resources | mobile_tab
    page = models.CharField(max_length=30, blank=True)   # built-in page key: about, work, resume, …
    label = models.CharField(max_length=40, blank=True)  # blank = default label
    url = models.CharField(max_length=300, blank=True)   # for custom/external links
    icon = models.CharField(max_length=40, blank=True)
    opens_new_tab = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)

# plus on SiteSettings (or a HeaderFooterSettings row):
#   header_cta_label, header_cta_href, show_search, show_theme_toggle, availability_status,
#   availability_text, footer_tagline, footer_cta_title, footer_cta_label, footer_cta_href,
#   footer_note ("Built with ♥ in Africa"), show_local_time, time_zone, show_back_to_top
```
- The backend already decides which navigation keys are visible (`navigation` in the site payload). This becomes the owner's ordered list, still filtered by "has published content".
- Availability status: `available` / `limited` / `booked` / `not_looking` / `hidden`, plus free text ("Booked until March").

## 3. Site text ("all public wording")

```python
class SiteCopy(models.Model):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='copy')
    key = models.CharField(max_length=80)        # e.g. 'work.hero.title'
    value = models.TextField(max_length=600)
    locale = models.CharField(max_length=10, default='en')   # ready for translation later
    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'key', 'locale'], name='unique_site_copy')]
```
- The frontend keeps a **default dictionary** (`lib/copy-defaults.ts`) with every key and its English default. The API returns only the overrides, and the page uses `copy('work.hero.title')`. A missing key never breaks a page.
- About 120 keys, for example: `home.hero.primary_cta`, `home.hero.secondary_cta`, `work.hero.eyebrow`, `work.hero.title`, `work.hero.intro`, `services.process.title`, `contact.hero.title`, `contact.form.success`, `contact.response_promise`, `insights.hero.title`, `footer.cta.title`, `notfound.title`, `article.share.title` …
- **Studio screen "Site text":** grouped by page, each key shows the default in grey, the owner's text, a character counter and a "Reset" button. A search box finds any text ("Where does 'Selected case studies' come from?").
- **Inline editing (later):** in preview mode, clicking a text on the page opens its key in a popover.

## 4. Simple pages

```python
class SitePage(Publication, Slugged):
    profile = models.ForeignKey(SiteProfile, ...)
    kind = models.CharField(max_length=12)      # now | uses | press | custom | privacy
    title = models.CharField(max_length=120)
    body = models.JSONField(default=empty_document)   # Tiptap, reuse the article renderer
    show_in_nav = models.BooleanField(default=False)
    meta_title / meta_description / noindex
```
- Lets the owner create a "Now", "Uses", "Press kit" or any custom page (for example "Mentorship") without code, using the existing rich-text pipeline (`backend/core/rich_text.py`, sanitised).
- The Privacy page text (today `app/(public)/privacy/page.tsx`) becomes a `SitePage` with a default template.

## 5. SEO & sharing settings (database instead of env)

- Site title pattern, default description, default OG image (or "auto": generated from the theme and portrait), Twitter/X handle (taken from the social links), Google/Bing/Yandex verification codes. These are currently env variables `GOOGLE_SITE_VERIFICATION` etc. in `app/layout.tsx:28-32`.
- Per-page overrides already exist for articles and projects; add them to the other page types via `SiteCopy` keys (`seo.<page>.title`, `seo.<page>.description`).

## 6. Caching

Each builder gets a cache tag (`home-layout`, `navigation`, `copy`, `pages`). Publishing in the Studio revalidates only that tag (the existing `lib/public-revalidation.ts` pattern). Drafts are previewed with the signed preview token, never cached publicly.
