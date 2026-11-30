# Glossary: every term, explained simply

## The two applications

**Frontend**
The part that draws the website and admin screens. In this project it is the Next.js app in `frontend/`.

**Backend**
The part that stores data and enforces rules. In this project it is the Django app in `backend/`.

**API**
A doorway for one program to ask another for data or to make a change. The backend exposes API addresses such as `/api/v1/public/homepage`.

**BFF (Backend For Frontend)**
A controlled middle layer in the frontend server. The browser talks to the BFF; the BFF talks to the backend. It adds safety checks instead of letting the browser call the backend directly.

**Server-side rendering**
Building the page on the server before sending it to the browser, so it loads with content instead of an empty shell.

**Database**
Where records are stored. This project uses PostgreSQL in normal operation. SQLite is used only for isolated tests.

**Migration**
A script that changes the database structure (for example, adds a table). Migrations must be applied deliberately to the correct database.

**Environment variable**
A named setting supplied outside the code, such as a database address or a secret. Values live in private environment files or a secret manager, never in public code.

**Secret**
A private value that must never be exposed, such as a password, signing key, or provider credential.

**Deploy**
Publishing the application to a live server. This project has deployment preparation but no live deployment was performed as part of this guide.

## Content and publishing

**Publication gate**
The rule that content is public only when it is published, approved, due, and has public parents. It is the main reason content can be “missing” from the public site.

**Draft**
Work in progress. Never visible to visitors.

**Published**
Marked for public display, but still requires approval and a due time.

**Archived**
Hidden but kept in the database. A soft delete.

**Approved**
A human has reviewed the content and marked it acceptable for publication. Approval alone does not make it public.

**Publish time (`publish_at`)**
The date and time when content becomes eligible to appear. A future time means scheduled.

**Revision**
A version number. It stops two edits from silently overwriting each other. A mismatch causes a conflict.

**Conflict (409)**
A “someone else changed this first” response. You must review and choose what to keep.

**Soft delete**
Hiding a record without permanently removing it. Most content here is archived, not destroyed.

**Preview**
A private rendering of content before publication. Previews are not public and are not indexed.

**Slug**
The readable part of a web address, such as `my-first-article` in `/articles/my-first-article`.

**Canonical URL**
The official address of a page, used to avoid duplicate-address confusion in search engines.

**`noindex`**
An instruction asking search engines not to list a page in results. It is not a security control.

**Featured flag**
A marker that promotes an item on the homepage or in lists.

## Media

**Media library**
The shared collection of uploaded images.

**Public image**
An image whose URL anyone can open. It stays accessible even if the content using it is later unpublished.

**Private image**
An image without a public URL, intended for internal use.

**Alt text**
A written description of an image for screen readers and failed-image states.

**Focal point**
The part of an image that should stay visible when it is cropped to different shapes.

**Consent**
Explicit permission to publish a photo, especially in the gallery.

**Media usage**
A record that links an image to content, protecting it from deletion while in use.

## Admin and security

**Superuser**
The highest-privilege account. Only a superuser can use the admin Studio.

**Session**
A signed-in period. Sessions can be listed and revoked.

**Cookie**
A small piece of data the browser stores for the site. Session cookies here are HttpOnly, meaning page scripts cannot read them.

**CSRF (Cross-Site Request Forgery)**
An attack where another site tries to make your browser perform an action. The app requires an exact origin and a matching token for changes.

**Two-factor authentication (2FA / TOTP)**
A second proof of identity: a rotating six-digit code from an authenticator app.

**Recovery code**
A one-time backup code used when the authenticator is unavailable. Save them offline; they are shown only once.

**Revoke**
Cancel a session so it can no longer be used.

**Rate limit**
A cap on how many requests are allowed in a period, to reduce abuse.

**HTTPS**
Encrypted web traffic. Required in production.

**HSTS**
A browser instruction to always use HTTPS for the site. Preload is a stronger, hard-to-reverse option.

**CSP (Content Security Policy)**
Rules telling the browser which scripts, styles, and media origins are allowed.

## Discovery and sharing

**Sitemap**
A list of public pages for search engines.

**`robots.txt`**
Instructions for crawlers. A request, not a lock.

**RSS / JSON Feed**
Standard formats for sharing new articles with feed readers.

**Structured data (JSON-LD)**
Machine-readable descriptions of a person, article, or project, used by search engines.

**Open Graph / social preview**
The title, description, and image shown when a link is shared.

## Email

**Provider acceptance**
The email service received the message. It does not prove the message reached an inbox.

**Double opt-in**
A subscription becomes active only after the visitor confirms by email.

**Suppression list**
Addresses that must never be emailed, such as unsubscribes and complaints.

**Idempotency key**
A stable identifier that prevents the same message from being sent twice.

**Worker**
A background command that processes queued email in bounded batches. It is not triggered by a page request.

## Development and testing

**Isolated test**
A test that uses temporary or disposable data, never the real database.

**Fixture**
Synthetic sample data used only for testing.

**Lint**
An automatic check for code style and common mistakes.

**Type check**
An automatic check that values match their declared types.

**Build**
The step that prepares the frontend for running or deployment.

**E2E (end-to-end) test**
A test that drives the app like a user, often in a real browser.
