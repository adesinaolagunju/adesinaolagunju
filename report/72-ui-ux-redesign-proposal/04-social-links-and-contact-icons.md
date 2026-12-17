# 04 — Social links and contact channels as icon buttons

## 1. The problem today

- `SocialLink` stores only `label` (free text) and `url` (`backend/core/models.py:244-248`). The site cannot know that "X" means the X/Twitter platform, so it cannot show the right icon.
- The footer prints the labels as underlined words (`components/public/shell.tsx:33-38`). The contact page does the same.
- Email and WhatsApp live in `SiteSettings` and appear as text. WhatsApp is not in the footer at all.
- In the Studio, the owner types a label and a URL by hand (`components/admin/profile-page.tsx:346-349`). Typos ("Linkedin", "linked in") and wrong URLs are easy to make.

## 2. The proposal

### 2.1 A platform registry (code, not database)

One file, `frontend/lib/social-platforms.ts`, mirrored by a choices list in Django, describes every supported platform:

```ts
export type SocialPlatform = {
  key: string;              // "linkedin"
  name: string;             // "LinkedIn"
  icon: ComponentType;      // SVG component
  brandColor: string;       // "#0A66C2" (used only on hover or in the "brand colours" style)
  category: "social" | "professional" | "code" | "creative" | "writing" | "video" | "audio"
          | "messaging" | "academic" | "payments" | "booking" | "other";
  input: "url" | "handle" | "phone" | "email";
  urlTemplate?: string;     // "https://www.linkedin.com/in/{handle}/"
  hosts?: string[];         // ["linkedin.com", "www.linkedin.com"] for URL validation
  placeholder: string;      // "your-name"
};
```

**Platforms to include (about 50).** The Studio dropdown is searchable and grouped:

| Group | Platforms |
|---|---|
| Social | Facebook, Instagram, X (Twitter), Threads, TikTok, Snapchat, Pinterest, Bluesky, Mastodon, Reddit, Tumblr, VK, WeChat, Weibo |
| Professional | LinkedIn, Upwork, Fiverr, Toptal, Contra, Wellfound (AngelList), Polywork, Crunchbase, Product Hunt, Indie Hackers |
| Code | GitHub, GitLab, Bitbucket, Stack Overflow, Dev.to, Hashnode, CodePen, Kaggle, LeetCode, HackerRank, Codewars, npm, PyPI, Hugging Face, Replit, Vercel |
| Creative | Behance, Dribbble, Figma Community, ArtStation, DeviantArt, Unsplash, Flickr, 500px |
| Writing | Medium, Substack, Blogger, WordPress, Ghost, Quora, Goodreads |
| Video | YouTube, Vimeo, Twitch, Kick, Rumble |
| Audio | Spotify, Apple Podcasts, SoundCloud, Audiomack, Boomplay, Anchor |
| Messaging | WhatsApp, WhatsApp Channel, Telegram, Telegram Channel, Signal, Discord, Slack, Messenger, Line, Viber |
| Academic | Google Scholar, ORCID, ResearchGate, Academia.edu, Semantic Scholar, SSRN |
| Payments / support | Patreon, Buy Me a Coffee, Ko-fi, PayPal.me, Paystack link, Flutterwave link, Selar, Gumroad |
| Booking | Calendly, Cal.com, Google Calendar booking, Zoom scheduler |
| Other | Website, Blog, RSS, Email, Phone, Linktree, Beacons, Google Maps (business), App Store, Google Play |

**Icons:** use the [Simple Icons](https://simpleicons.org) SVG set (CC0) for brand marks and [Lucide](https://lucide.dev) for generic ones (globe, mail, phone, rss, map-pin). Import icons one by one so only the icons in use are bundled. Some brands (for example LinkedIn) have asked Simple Icons to remove their logo. For those, use the official asset from the brand's media kit, follow its guidelines, and check each icon before shipping. Brand logos are trademarks: use them only to link to the owner's own profiles, unmodified apart from monochrome colouring.

### 2.2 Database changes

```python
class SocialLink(Publication, Slugged):
    profile = models.ForeignKey(SiteProfile, ...)
    platform = models.CharField(max_length=40, choices=SocialPlatform.choices, default='website')  # NEW
    handle = models.CharField(max_length=120, blank=True)                                          # NEW
    label = models.CharField(max_length=80, blank=True)   # now optional: custom tooltip / accessible name
    url = models.URLField(...)                            # built from handle + template, or entered directly
    position = models.PositiveIntegerField(default=0)
    show_in_header = models.BooleanField(default=False)   # NEW
    show_in_footer = models.BooleanField(default=True)    # NEW
    show_in_hero = models.BooleanField(default=False)     # NEW
    show_on_contact = models.BooleanField(default=True)   # NEW
    show_on_links_page = models.BooleanField(default=True) # NEW (/links page, file 06)
    is_primary = models.BooleanField(default=False)       # NEW: highlighted (e.g. "Follow on LinkedIn")
    follower_count = models.PositiveIntegerField(null=True, blank=True)  # NEW, optional social proof
```

- **Data migration:** guess `platform` from the URL host for the 6 existing rows (linkedin.com → linkedin, github.com → github, x.com → x, instagram.com → instagram, tiktok.com → tiktok, facebook.com → facebook). Unknown hosts become `website`.
- **Validation:** if the platform has `hosts`, the URL host must match. Only `https` is allowed (`http` is accepted and upgraded where possible). Credentials in URLs are rejected (already done in `lib/public-site.ts`).
- **Email, phone and WhatsApp** stay in `SiteSettings` (they have privacy toggles), but the public API returns them **in the same `channels` list** as social links, each with a `platform` key. The frontend then renders all of them with one component.

### 2.3 Public API shape

```json
"channels": [
  {"platform": "whatsapp", "url": "https://wa.me/234XXXXXXXXXX", "label": "WhatsApp", "placements": ["footer","contact","hero","floating"], "primary": true},
  {"platform": "email", "url": "mailto:owner@example.com", "label": "Email", "placements": ["footer","contact"]},
  {"platform": "linkedin", "url": "https://www.linkedin.com/in/…", "label": "LinkedIn", "placements": ["header","footer","contact","hero"]}
]
```

### 2.4 Where icons appear on the public site

| Placement | Look |
|---|---|
| **Footer** | A row of round icon buttons (40–44 px), the primary or highlight colour on dark, each with a tooltip and `aria-label="LinkedIn (opens in a new tab)"`. Email and WhatsApp included. |
| **Header** (optional) | 2–3 small icons next to the CTA on desktop, hidden on mobile (they move to the menu sheet). |
| **Hero** (optional) | "Find me on" plus an icon row under the buttons. |
| **Contact page** | Large **channel cards**: icon, platform name, handle, one-line purpose ("Fastest reply — WhatsApp"), arrow. WhatsApp gets a green button: "Chat on WhatsApp". |
| **Floating action button** (optional) | WhatsApp or "Let's talk" bubble in the bottom-right corner on mobile, toggled in Appearance. |
| **Article author box** | Small icon row under the author's name. |
| **/links page** | A full-width button per channel, link-in-bio style (file 06). |
| **Share buttons** on articles and case studies | Separate feature: "Share on X / LinkedIn / WhatsApp / Facebook / Copy link", using share-intent URLs. These are not the owner's profiles. |

**Icon style** (set in Appearance): Monochrome (theme colour) · Brand colours · Outline · Filled circle · Square tile.

### 2.5 Studio design: Contact & social

```
┌ Contact & social ──────────────────────────────────────────────────────────┐
│ Contact channels                                                            │
│  ✉  Email      [owner@example.com      ]  [● Public]  Show in: ☑Footer ☑Contact │
│  🟢 WhatsApp   [+234 …                 ]  [● Public]  Message: [Hello! I saw…] │
│  ☎  Phone      [                       ]  [○ Hidden]                        │
│  📍 Location   [Ede, Osun State, Nigeria]  [● Public]  Time zone: [WAT ▾]    │
│  📅 Booking    [Calendly ▾][https://calendly.com/…]                          │
│                                                                             │
│ Social profiles                                    [+ Add profile ▾ search] │
│  ⋮⋮ [in] LinkedIn   linkedin.com/in/adesinaolagunju   ☑Footer ☑Hero ☐Header ★ ✎ 🗑 │
│  ⋮⋮ [gh] GitHub     github.com/adesinaolagunju        ☑Footer ☑Hero ☐Header   ✎ 🗑 │
│  ⋮⋮ [𝕏]  X          x.com/AdesinaOlagunju            ☑Footer ☐Hero ☐Header   ✎ 🗑 │
│  …  (drag ⋮⋮ to reorder)                                                     │
│                                                                             │
│ Preview: [footer icon row as it will look]                                  │
└─────────────────────────────────────────────────────────────────────────────┘
```

- **"Add profile"** opens a searchable dropdown: icon plus name, grouped by category. Picking a platform shows the right input: a **handle** field with the fixed prefix shown (`https://github.com/` `[your-name]`), or a full URL, or a phone number.
- Pasting a full URL into the handle field is detected and split automatically.
- A "Test link" button opens the URL in a new tab.
- **Drag to reorder** (keyboard accessible: move up/down buttons too).
- A **WhatsApp pre-filled message** (optional), so the button opens `https://wa.me/<number>?text=<message>`.
- The **live preview** of the footer icon row sits under the list.

## 3. Accessibility

- Every icon-only button has an accessible name (`aria-label`) and a visible tooltip on hover/focus.
- Touch targets of at least 44 × 44 px; a focus ring in the theme focus colour.
- Links that open a new tab say so to screen readers (already done today; keep it).
- Icons are `aria-hidden="true"`; the name comes from the link.

## 4. Tests

- Platform guess migration: the 6 current URLs map to the right platforms.
- Validation: `github` with a `linkedin.com` URL is rejected; a handle builds the right URL; `javascript:` and credentials in URLs are rejected.
- Footer renders icons with accessible names; no visible text labels unless the style asks for them.
- Studio: add, reorder, toggle placements, delete; the e2e fixture mirrors the backend rules.
