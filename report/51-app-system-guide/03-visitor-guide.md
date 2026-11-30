# What a visitor sees and can do

This is a tour of the public website. Which pages appear depends on what the owner has published. If a page has no public content, it is hidden from navigation or shows a neutral unavailable message.

## The homepage (`/`)

The homepage is assembled from published content:

- the profile name, headline, and biography;
- the official portrait, if one is registered and public;
- up to three featured projects;
- up to three featured articles;
- up to four featured gallery photos;
- up to three initiatives and two programmes;
- up to three milestones and one philosophy section;
- an enquiry button only when an available service has an approved enquiry link.

If no public profile or settings exist, the homepage shows “Published information is not available right now.” That is a content/setup state, not a crash.

## Identity pages

- `/about` — biography and approved identity sections.
- `/my-story` — longer biography chapters, when published.
- `/journey` — timeline milestones.
- `/philosophy`, `/vision` — philosophy and vision sections.
- `/profile` — the public profile summary.

Private sections, private source notes, and unpublished chapters never appear.

## Career pages

- `/experience` — roles, including confidential roles shown only as a dated “Confidential experience — details withheld”.
- `/education` — schools and programmes.
- `/skills` — named skills and groups, without invented scores or percentages.
- `/certifications` — credentials; a verification link appears only when the record is marked verified.
- `/resume` — a printable résumé, shown only if the owner enabled it and public career content exists. It also offers an approved PDF download.

## Portfolio (`/portfolio`, `/portfolio/<slug>`)

A published case study can include the role, dates, problem, solution, architecture, outcomes with evidence, lessons, technology stack, images, and external links.

- Confidential projects are not shown publicly.
- Outcome numbers appear only when the claim has been approved.
- Links open in a new tab and are labelled as external.
- If a screenshot is missing or private, the page shows a “Screenshot withheld” placeholder rather than a broken image.

## Writing and articles

- `/writing` — the writing landing area with taxonomy.
- `/articles` — the reading list, nine articles per page, with search and category/tag filters.
- `/articles/<slug>` — a full article with a table of contents, reading progress, code highlighting, references, author details, and related articles.
- `/articles/category/<slug>` and `/articles/tag/<slug>` — filtered archives.

Drafts, archived articles, and articles scheduled for the future are not visible. Articles marked “noindex” are excluded from the sitemap.

## Gallery (`/gallery`, `/gallery/<slug>`)

Published gallery photos can be filtered by category, album, or year. A photo appears only when it is approved, published, due, consented, and uses a ready public image.

The lightbox can be operated with arrow keys, Escape, and touch swipe. Public image URLs are accessible independently of the gallery state, so the owner must never upload confidential material as a public image.

## Professional pages

- `/initiatives` — initiatives and programmes.
- `/teaching` — teaching resources.
- `/speaking` — speaking events.
- `/media` — media appearances.

Public metrics and video embeds appear only when rights/verification are approved. Videos load only after the visitor chooses to load them.

## Influences and services

- `/influences` — people, ideas, or works that shaped the owner, with optional public references.
- `/services` — available services, with an enquiry button only when a published, available service supplies an approved link.

Naming an influence is not an endorsement, and no service or testimonial is invented.

## Search (`/search`)

Visitors can search public content. Results include only published, approved, due items. Private, draft, confidential, and unconsented content is never returned.

## Contact (`/contact`)

A visitor can send a name, email, subject, message, and explicit consent.

- The form submits through the site’s own server, not directly to the database.
- The message is saved before an email notification is attempted.
- A repeated submission key prevents accidental duplicates.
- The public page may also show an approved contact email, WhatsApp number, and social links if configured.

The owner reads messages in the admin inbox. “Provider accepted” means the email service accepted the message, not that it landed in an inbox.

## Newsletter (`/newsletter`, `/newsletter/confirm`, `/newsletter/unsubscribe`)

When enabled, a visitor can:

1. enter an email and consent to the privacy notice;
2. receive a confirmation email;
3. confirm the subscription;
4. unsubscribe at any time.

The public form stays unavailable until the owner completes newsletter activation. Confirmation and unsubscribe links use one-time tokens; one-click unsubscribe is supported for compatible email clients.

## Theme, navigation, and sharing

- The header has desktop navigation and a mobile menu that closes with Escape.
- A theme toggle switches light/dark for the current page session; the operating-system preference supplies the default.
- Article pages offer copy-link sharing.
- A skip link lets keyboard users jump to the main content.

## Empty or unavailable states

A neutral message usually means one of these:

- the owner has not published that section yet;
- the content is scheduled for the future;
- consent, approval, or a public image is missing;
- the backend is temporarily unreachable;
- the configured profile slug does not match a public profile.

These states are deliberate. They prevent the site from showing drafts, private notes, or invented placeholder content.
