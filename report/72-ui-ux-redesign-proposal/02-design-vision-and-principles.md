# 02 — Design vision and principles

## 1. The goal in one sentence

> A personal brand platform that feels like a **premium magazine about one person** for visitors, and like a **calm, modern design tool** for the owner. Everything (words, colours, sections, links) is controlled from the Studio, with no code.

## 2. Who visits, and what they need in 10 seconds

| Visitor | What they want | What the site must show first |
|---|---|---|
| Recruiter / employer | Can this person do the job? | Headline, current role, top skills, 3 best projects, verified certificates, résumé download |
| Client | Can they build my product, and how do I start? | Services, case studies with results, testimonials, price range or "from", booking/WhatsApp button |
| Learner / student | What can I learn from them? | Initiatives, programmes, teaching resources, articles |
| Media / event organiser | Who are they, and can I invite them? | Short bio, press photo, speaking topics, past talks, press kit download |
| Community / friend | Their story and ideas | About, timeline, essays, gallery, social profiles |

The home page should **route each visitor type within one scroll**, for example with "I'm hiring / I need a product / I want to learn / I'm a journalist" quick paths.

## 3. Brand personality (for this owner; every value is editable)

- **Confident, not loud.** Large type, generous space, one strong accent colour.
- **African and modern.** Warm neutrals and gold accents. Optional, subtle geometric patterns (kente/adinkra-inspired lines) used as decoration only, chosen in the theme settings.
- **Evidence over claims.** Verified badges, real numbers and links to live products. The current "verified facts only" rule stays.
- **Human.** Portrait, story, handwriting-style signature (optional upload) and gallery.

## 4. Design principles

1. **Content first, chrome last.** Each page has one job and one primary action.
2. **Every list is visual.** Projects, credentials, influences, initiatives and services get an image, logo or icon. When none exists, generate a tasteful fallback (monogram tile in the brand colour, or the issuer's initials).
3. **Show, then tell.** A headline number or image first, the paragraph second.
4. **Progressive disclosure.** Long text (chapters, case studies) is broken into scannable blocks with "Read more", tabs, accordions or a reading layout.
5. **One system, many looks.** One component library. Colours, fonts, radius, density and hero style are theme values, so two owners using the same app can look completely different.
6. **Never show emptiness.** A section with no published content is hidden automatically. The Studio shows the owner a hint ("Add a speaking event to show this section").
7. **Icons for channels, words for ideas.** Social and contact channels are icon buttons with accessible names. Navigation and content stay in words.
8. **Fast by default.** Every public page renders under 1 second from cache. Images are served at the right size (Cloudinary transforms). Motion respects `prefers-reduced-motion`.
9. **Accessible by default.** WCAG 2.2 AA. The theme editor refuses colour pairs that fail contrast (see file 03).
10. **The Studio is a product too.** Same quality bar as the public site: icons, cards, previews, keyboard shortcuts and friendly empty states.

## 5. Visual direction

| Element | Direction |
|---|---|
| Layout | 12-column grid, max width about 1,200 px for content and about 720 px for reading. Bento-grid cards on the home page. Full-bleed bands for the hero and calls to action. |
| Typography | Two families only: a display/heading face and a text face, plus an optional serif for long reading. Chosen from a curated list in Appearance (file 03). A fluid type scale with `clamp()`. |
| Colour | Brand **primary** (dark, for surfaces and headings), **accent** (for buttons and links), **highlight** (for small decoration, like the current gold), neutrals generated from the primary. Light and dark modes. |
| Shape | Theme-controlled radius: square, soft (8 px) or round (16–24 px). Cards use a 1 px border plus a very soft shadow, and lift on hover. |
| Imagery | Portrait cut-out or duotone option. Project images shown in a device frame (browser or phone mock-up) instead of raw cropped screenshots. |
| Icons | One outline icon set for the UI (Lucide). Brand icons for social platforms (file 04). |
| Motion | 150–250 ms ease-out. Fade-up on scroll for sections, card lift on hover, number count-up for stats, smooth page transitions (View Transitions API). Can be turned off in Appearance. |
| Texture | Optional subtle background pattern or grain in the hero, selectable in Appearance (none / dots / grid / African geometric line). |

## 6. Reference patterns (no copying of any single site)

These are common patterns from good personal sites and portfolio products, described generically:

- **Bento grid "at a glance" section:** current role, location and time zone, availability, top stack, latest article and a mini-map of skills, as tiles of different sizes.
- **Sticky side index for long stories:** the About chapters get a progress rail.
- **Case-study template:** hero with device mock-up, then a facts bar (role, team, duration, stack, links), then the problem, approach, architecture diagram, results with big numbers, gallery and lessons.
- **Résumé page that is also printable:** a clean print stylesheet plus a generated PDF.
- **Link-in-bio page** (`/links`): a mobile-first page of big buttons with social icons, for use on Instagram and TikTok bios.
- **Command palette search** (`Ctrl/⌘ + K`) on both the public site and the Studio.

## 7. Success measures

- Lighthouse: Performance ≥ 90 on mobile, Accessibility 100, SEO 100.
- Every public page responds from cache in under 1 s (today, Experience times out).
- The owner can change brand colours, fonts, the homepage section order, social links and all public wording **without editing code or redeploying**.
- A brand-new owner can go from an empty install to a published site in **under 30 minutes** with the setup wizard (file 11).
