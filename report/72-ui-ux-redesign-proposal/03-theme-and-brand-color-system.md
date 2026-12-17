# 03 — Theme and brand colour system (owner-controlled)

The owner asked for **a place in the Studio to choose the brand colour and change the colour combination of the website.** This file describes how to do that safely, without code.

## 1. How it works (overview)

```
Studio ▸ Site ▸ Appearance
   │  owner picks a preset or custom colours, fonts, shape, styles
   │  live preview updates instantly (draft theme, not public)
   │  "Publish theme"
   ▼
Django: SiteTheme row (validated: hex format, contrast, allowed fonts)
   ▼
Next.js root layout reads the published theme (cached, tag "theme")
   ▼
<style>:root{--color-primary:…;--color-accent:…;…}</style> in <head>
   ▼
Every component uses only CSS variables, so the whole site changes at once
```

- The frontend already uses CSS variables (`--navy`, `--green`, `--gold`, `--paper` … in `app/globals.css`). The change is to **generate those variables from the database** instead of hard-coding them, and to rename them to role-based names (`--color-primary`, not `--navy`).
- The theme is rendered on the server, inside `<head>`. That gives no flash of the wrong colours, needs no client JavaScript, and keeps it SEO-safe.
- Publishing the theme revalidates the `theme` cache tag (the same mechanism as `lib/public-revalidation.ts`).

## 2. What the owner can control

### 2.1 Colours (the "Colours" tab)

| Setting | Role on the site | Example (current brand) |
|---|---|---|
| **Primary** | Hero and footer backgrounds, headings, dark surfaces | `#14213D` (navy) |
| **Accent** | Buttons, links, active navigation, focus ring | `#167D4B` (green) |
| **Highlight** | Small decorations: rules, badges, icons on dark backgrounds, stars | `#E5B45A` (gold) |
| **Background** | Page background | `#FAFAF7` (paper) |
| **Surface** | Cards, inputs | `#FFFFFF` |
| **Text** | Body text | `#252A32` |
| **Muted text** | Captions and meta (auto-derived; can be overridden) | `#5B616B` |
| **Success / Warning / Danger** | Status colours (advanced; defaults provided) | |

The Studio **generates the full shade scales automatically** (50 → 950) from each base colour, using the OKLCH colour space so that the steps look even. Hover, pressed, subtle-background and border colours come from those scales, so the owner only picks 3–6 colours.

### 2.2 Ready-made palettes (one click)

Each preset is a full, contrast-checked set. The owner can start from a preset and then adjust it.

| Preset | Primary | Accent | Highlight | Background | Mood |
|---|---|---|---|---|---|
| **Midnight Gold** (current) | `#14213D` | `#167D4B` | `#E5B45A` | `#FAFAF7` | Serious, trustworthy, Pan-African |
| **Terracotta** | `#3B1F14` | `#B4442A` | `#E9A23B` | `#FBF6F0` | Warm, earthy, creative |
| **Kente** | `#1B1B1B` | `#0B7A3B` | `#F2B705` | `#FFFDF7` | Bold, cultural, high contrast |
| **Ocean** | `#0B3954` | `#087E8B` | `#FF5A5F` | `#F7FAFC` | Calm, technical |
| **Forest** | `#1F3D2B` | `#2F7D4F` | `#C9A227` | `#F7F8F3` | Natural, grounded |
| **Royal** | `#2A1B4A` | `#5B3FD1` | `#F0B429` | `#FAF9FF` | Premium, visionary |
| **Sand & Ink** | `#1C1C1C` | `#8C5A2B` | `#D9B26F` | `#F6F1E7` | Editorial, writer |
| **Monochrome** | `#111111` | `#111111` | `#E11D48` | `#FFFFFF` | Minimal, design-led |

Each preset also has a **dark-mode variant** (see §2.5). Estimated contrast for the accent on its background is above 4.5:1. The validator (§4) checks every pair again on save.

### 2.3 Typography (the "Fonts" tab)

- **Heading font** and **body font**, each chosen from a curated list of about 15 Google fonts that are self-hosted with `next/font`. For example: Montserrat, Inter, Plus Jakarta Sans, DM Sans, Manrope, Sora, Space Grotesk, Outfit, Poppins, Lora, Playfair Display, Fraunces, Source Serif 4, Merriweather, IBM Plex Sans.
- **Reading font** for articles (optional serif).
- **Type scale**: compact, default or large.
- Font pairs are offered as presets ("Modern: Sora + Inter", "Editorial: Fraunces + Source Serif", "Classic: Playfair + Lora", "Tech: Space Grotesk + IBM Plex Sans").

**Technical note:** `next/font` needs fonts declared at build time. Declare the whole curated list in `app/fonts.ts`; each font is only downloaded by the browser when its CSS variable is actually used. Then switch with `--font-heading: var(--font-sora)`. No arbitrary font URLs, for security and performance.

### 2.4 Shape and style (the "Style" tab)

| Setting | Options |
|---|---|
| Corner radius | Square (0) · Soft (8 px) · Round (16 px) · Pill buttons |
| Button style | Solid · Outline · Soft (tinted) · Gradient (primary → accent) |
| Card style | Flat border · Soft shadow · Elevated · Glass (blur) |
| Header style | Solid · Transparent over the hero · Glass/blur on scroll · Centred logo |
| Footer style | Dark (primary) · Light · Accent band on top |
| Hero layout | Split (text + portrait) · Centred · Full-bleed photo · Minimal text only · Video background |
| Background pattern | None · Dots · Grid · Geometric (African-inspired line pattern) · Grain |
| Density | Comfortable · Compact |
| Motion | Full · Subtle · None |
| Link style | Underline · Underline on hover · Colour only |

### 2.5 Light and dark mode

- **Mode setting:** Light only · Dark only · Follow the visitor's system · Visitor can toggle (shows a sun/moon button in the header).
- Dark colours are **derived automatically** from the light palette (for example, background becomes primary-950, surface becomes primary-900, and the accent is lightened to keep contrast). The owner can override each one.
- Implementation: `[data-theme="dark"]` variables plus `color-scheme`. The toggle stores the choice in a cookie (not `localStorage`) so the server renders the right mode with no flash.

### 2.6 Brand assets (the "Identity" tab)

- Logo (light and dark versions), monogram or initials fallback, favicon (auto-generated from the logo or monogram), social share image template (colour + portrait + headline), optional signature image.
- The `theme-color` meta tag and the web manifest colours come from **Primary** automatically.

## 3. Studio screen design: Appearance

```
┌ Appearance ──────────────────────────────────────── [Discard] [Publish theme] ┐
│ ┌ Tabs ─────────────┐ ┌ Live preview (iframe of the real site) ────────────┐ │
│ │ ● Presets         │ │ [Desktop] [Tablet] [Mobile]   [Light ◐ Dark]        │ │
│ │ ○ Colours         │ │                                                     │ │
│ │ ○ Fonts           │ │   (the home page, rendered with the draft theme)    │ │
│ │ ○ Style           │ │                                                     │ │
│ │ ○ Identity        │ │                                                     │ │
│ │                   │ │                                                     │ │
│ │ Primary  [■ #14213D] [picker] │                                           │ │
│ │ Accent   [■ #167D4B] ✓ AA 5.6:1                                          │ │
│ │ Highlight[■ #E5B45A] ⚠ Decoration only on light background               │ │
│ │ …                 │ │                                                     │ │
│ │ [Reset to preset] │ │                                                     │ │
│ └───────────────────┘ └─────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────────┘
```

- Each colour field has a **swatch, a hex input, a picker and a contrast badge** (`AA 5.6:1` in green, `Fails 2.1:1` in red).
- "Suggest a fix" button: the system nudges the lightness of the failing colour until it passes.
- The preview is the real public site in an iframe at `/?theme-preview=<signed token>`. The draft theme is applied only when the request carries a valid, short-lived token signed by the backend, so visitors can never see a draft.
- **Version history:** the last 10 published themes, each with a "Restore" button.

## 4. Validation and safety (backend)

- Hex colours must match `^#[0-9A-Fa-f]{6}$`. Fonts and enum options must come from allow-lists. Nothing free-form is ever interpolated into CSS, so there is **no CSS injection**.
- Contrast rules, using the WCAG relative-luminance formula, are enforced in the serializer:
  - Text on background ≥ 4.5:1; muted text on background ≥ 4.5:1.
  - Accent (as button background) against button text ≥ 4.5:1. Button text is automatically white or black, whichever passes.
  - Accent as link text on background ≥ 4.5:1. If it fails, links fall back to a darker accent shade automatically and the owner is told.
  - Focus ring against background ≥ 3:1.
  - Highlight is marked "decoration only" when it is below 3:1 on the background (today's gold on paper is about 1.8:1, as the comment in `globals.css` notes).
- Only superusers can edit the theme (as for all Studio routes). Every change is written to the audit log.

## 5. Data model sketch

```python
class SiteTheme(Timestamped):
    profile = models.OneToOneField(SiteProfile, on_delete=models.CASCADE, related_name='theme')
    preset = models.CharField(max_length=30, default='midnight-gold')
    # light palette (hex)
    primary = models.CharField(max_length=7, default='#14213D')
    accent = models.CharField(max_length=7, default='#167D4B')
    highlight = models.CharField(max_length=7, default='#E5B45A')
    background = models.CharField(max_length=7, default='#FAFAF7')
    surface = models.CharField(max_length=7, default='#FFFFFF')
    text = models.CharField(max_length=7, default='#252A32')
    muted = models.CharField(max_length=7, blank=True)          # blank = derived
    dark_overrides = models.JSONField(default=dict, blank=True)  # {"background": "#0B1222", ...}
    mode = models.CharField(max_length=10, default='light')   # light | dark | system | toggle (TextChoices in real code)
    heading_font = models.CharField(max_length=40, default='montserrat')
    body_font = models.CharField(max_length=40, default='inter')
    reading_font = models.CharField(max_length=40, default='playfair')
    type_scale = models.CharField(max_length=10, default='default')
    radius = models.CharField(max_length=10, default='soft')
    button_style = models.CharField(max_length=12, default='solid')
    card_style = models.CharField(max_length=12, default='border')
    header_style = models.CharField(max_length=12, default='solid')
    footer_style = models.CharField(max_length=12, default='dark')
    hero_layout = models.CharField(max_length=12, default='split')
    pattern = models.CharField(max_length=12, default='none')
    motion = models.CharField(max_length=8, default='full')
    logo = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.PROTECT, related_name='+')
    logo_dark = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.PROTECT, related_name='+')
    favicon = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.PROTECT, related_name='+')
    draft = models.JSONField(default=dict, blank=True)   # unpublished edits; published values live in the columns
    revision = models.PositiveIntegerField(default=1)

class SiteThemeVersion(Timestamped):   # history for "Restore"
    theme = models.ForeignKey(SiteTheme, on_delete=models.CASCADE, related_name='versions')
    snapshot = models.JSONField()
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
```

Use `TextChoices` for every option in the real code. A data migration creates the row with today's values, so the site looks identical until the owner changes something.

## 6. Frontend implementation notes

1. **Rename tokens to roles** in `globals.css`: `--color-primary`, `--color-accent`, `--color-highlight`, `--color-bg`, `--color-surface`, `--color-text`, `--color-muted`, plus generated `--color-primary-50 … -950`, and the same for accent. Keep the old names as aliases during the migration, then delete them.
2. Map Tailwind v4 to these variables with `@theme inline { --color-primary: var(--color-primary); … }` so utilities like `bg-primary` and `text-accent` work.
3. `lib/public-theme.ts` (server only, `"use cache"`, `cacheTag('theme')`) fetches `/api/v1/public/theme/<slug>` and returns validated values. It falls back to the built-in defaults on any error, so a backend failure can never break the styling.
4. `app/layout.tsx` renders `<style id="theme">{css}</style>` and sets `data-radius`, `data-buttons`, `data-header` and similar attributes on `<html>`. Components style themselves from those attributes with CSS (no JavaScript).
5. `viewport.themeColor` and the manifest read **Primary** instead of the fixed `#14213D`.
6. The Studio uses **its own neutral theme**, so a bad public palette never makes the admin unreadable. It can optionally use the brand accent for its primary buttons.

## 7. Tests to add

- Serializer: rejects non-hex values, unknown fonts and failing contrast; accepts every preset.
- Contrast utility: unit tests with known pairs (for example `#FFFFFF`/`#000000` = 21:1).
- Frontend: the layout renders the variables from a fixture theme; falls back when the API fails; no flash (a server-rendered snapshot test); dark-mode cookie respected.
- E2E: change the accent in Appearance, publish, and the public button colour changes.
- Accessibility (axe) run against every preset, in light and dark.
