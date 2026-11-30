# The app in plain English

## A simple way to picture it

Think of the application as a small business with two rooms:

- **The shop window** — the public website. Anyone can walk past and look.
- **The back office** — the admin Studio. Only the owner can enter, and it is where the products (content) are prepared and put on display.

Behind the back office is a **records room** (the Django database and API). It stores everything and enforces the rules: what is allowed, who is allowed, and what is ready to be shown. It is not open to the public.

The **shopfront and reception desk** (the Next.js app) is what people actually talk to. A visitor’s browser only ever talks to the shopfront. The shopfront then walks to the records room on the visitor’s behalf. The public can never walk into the records room directly.

## Why there are two halves

The app is split on purpose:

- **Django** (in `backend/`) is the record keeper and rule enforcer. It owns the content, the database, the publishing rules, and the permission checks.
- **Next.js** (in `frontend/`) is the face of the site and the reception desk. It draws the pages people see and passes admin/form requests to Django through a controlled doorway called the **BFF** (Backend For Frontend).

This means a mistake in the shopfront cannot override the rules in the records room. Even if someone tries to sneak a request past the shopfront, Django checks permission and publication state again.

## What a visitor can do

A visitor can, depending on what the owner has published:

- read the homepage, biography, career, portfolio, writing, gallery, and professional pages;
- search the site;
- read articles and browse categories and tags;
- look at photos in the gallery;
- download or print a résumé, if the owner enabled it;
- send a contact message;
- subscribe to the newsletter, confirm the subscription, and unsubscribe;
- switch between light and dark theme;
- share links to pages and articles.

If a section has no published content, it is hidden or shows a neutral “not available” message. That is normal and intentional — the site never invents content.

## What the owner can do

After signing in at `/admin`, the owner can:

- create and edit the site profile and settings;
- write biography/identity sections, career history, skills, and certifications;
- build portfolio case studies;
- write and publish articles with a rich-text editor;
- manage gallery photos, albums, and consent;
- manage initiatives, teaching, speaking, and media appearances;
- manage influences and services;
- read contact messages and retry notifications;
- manage newsletter subscribers, campaigns, and delivery reports;
- review aggregate analytics and audit history;
- change privacy settings;
- manage security: sessions, optional two-factor authentication, and recovery codes.

The owner account is special: it is a **superuser**. There is no public sign-up and no public password reset. The account must be created deliberately on the correct database by someone with server access.

## The golden rule: nothing is public until it is ready

Almost every kind of content follows the same three-part rule:

1. **Approved** — a human has reviewed it and marked it approved.
2. **Published** — its status is “published”, not “draft” or “archived”.
3. **Due** — its publish time is now or in the past (or it has no future schedule).

It must also have a public parent. For example, an article needs a public profile and public site settings. A gallery photo needs a public profile, public settings, a ready public image, and consent.

If any part is missing, the public API hides the content. This is why a page can look empty even though the content exists in the Studio.

## Draft, published, and archived

- **Draft** — work in progress. Never public.
- **Published** — intended to be public, but still needs approval and a due date.
- **Archived** — removed from public view but kept in the database. Archiving is a soft delete; most content cannot be permanently deleted.
- **Revision** — a version number. It prevents two edits from silently overwriting each other. If someone else changed the record first, you get a conflict and must choose what to do.

## What “working together” looks like

A typical public page view:

1. The visitor opens `https://site.example/about`.
2. The Next.js server asks Django for the published “about” data.
3. Django checks the publication rules and returns only public data.
4. Next.js draws the page.
5. If anything is unavailable, Next.js shows a neutral fallback instead of an error.

A typical admin action:

1. The owner signs in at `/admin`.
2. The browser gets a short-lived session cookie; it never sees a password or signing key.
3. Each admin action goes to the Next.js BFF, which checks the request’s origin and a CSRF token.
4. The BFF forwards the action to Django with a server-only secret.
5. Django checks the session, the superuser permission, and the data rules again.
6. Only then is the change saved.

## Running it on your own computer (in plain terms)

You need two programs running at the same time:

- the **backend** (Django) on port 8000;
- the **frontend** (Next.js) on port 3000.

Then open `http://localhost:3000`.

The frontend must know where the backend is (a setting called `BACKEND_URL`), and both must share a private password-like value called `INTERNAL_AUTH_SECRET` so the back office can talk to the records room. These values belong in private environment files, never in code or screenshots.

If the backend cannot reach its database, the shopfront may still load but content and login will fail. If the database address cannot be resolved, that is a network problem, not a code problem.

## What this guide does not promise

- It does not mean the site is deployed or indexed by search engines.
- It does not guarantee email lands in an inbox.
- It does not certify accessibility or performance.
- It does not replace the owner runbooks in `docs/`.
