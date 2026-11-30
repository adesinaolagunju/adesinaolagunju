# Admin Studio: getting in and finding your way

## What the admin area is

The admin Studio is a private back office at `/admin`. It is where content is created, reviewed, and published. It is not linked from the public website, and it is not a public account system.

Only an **active superuser** can use it. There is no public sign-up and no public password reset.

## Before the first sign-in

Someone with server access must, on the correct database:

1. apply migrations (`python manage.py migrate`);
2. create the owner account (`python manage.py createsuperuser`).

Do this only on the approved database. Never treat `backend/db.sqlite3` as the live database.

## Signing in

1. Open `/admin`.
2. Enter the superuser username and password.
3. If two-factor authentication is enabled, enter the six-digit code from the authenticator app (or a one-time recovery code).
4. After success, the Studio shell appears.

Behind the scenes:

- the browser gets short-lived, HttpOnly cookies — it never sees the signing keys;
- every admin action passes through the site’s own server (the BFF), which checks the request origin and a CSRF token;
- Django checks the session, the superuser permission, and the data rules on every request.

If login says “Service unavailable” (503) and no backend log appears, the front office could not reach the records room. That is usually a configuration issue (wrong backend address or mismatched internal secret), not a wrong password.

## The main areas

| Area | What it is for |
| --- | --- |
| Dashboard | A quick overview of profiles, settings, media, and recent activity. |
| Profiles | Create and edit the site profile and its settings. |
| Identity | Biography chapters, philosophy, vision, milestones, and portrait. |
| Career | Organizations, education, experience, skills, certifications, credential import. |
| Portfolio | Case studies, sections, metrics, links, images, and technologies. |
| Writing | Articles, categories, tags, rich-text editing, previews, revisions. |
| Gallery | Photos, albums, categories, tags, consent, and ordering. |
| Professional | Initiatives, programmes, teaching, speaking, and media appearances. |
| Editorial | Influences and services. |
| Inbox | Private contact messages and notification retries. |
| Newsletter | Subscribers, campaigns, delivery reports, settings, and suppression list. |
| Analytics | Aggregate page-view counts and top public content. |
| Privacy | Whether first-party collection is on, and retention windows. |
| Security | Sessions, two-factor setup, recovery codes, and revoke-all. |
| Design system | An internal showcase of components. Not public content. |

## How the screens behave

- **Sidebar**: on desktop it can collapse; on mobile it opens as a disclosure.
- **Navigation search**: finds Studio pages quickly.
- **Breadcrumbs**: show where you are.
- **Toasts**: brief success or error messages.
- **Unsaved-changes prompt**: warns before leaving an editor with unsaved work. It covers page unload and in-app link/sign-out clicks, but not every possible browser navigation.
- **Tables**: support filters, search, sorting in places, and page numbers.
- **Previews**: private and never cached; they are for review, not public sharing.

## The most important habits

1. **Approval is not publication.** Setting “approved” alone does not show content. It also needs status “published” and a due publish time, plus public parents.
2. **Use preview before publishing.** Previews show how the content will look without exposing it publicly.
3. **Watch the revision number.** If someone else edited the same record, you will get a conflict. Choose “use latest saved version” or “overwrite with my version” deliberately.
4. **Archive instead of delete.** Most content is archived (hidden but kept). Permanent deletion is intentionally limited.
5. **Never put confidential material in public media.** A public image URL works even if the content using it is later unpublished.

## Security page basics

- See your active sessions and revoke one, or sign out everywhere.
- Optionally enable two-factor authentication with an authenticator app.
- Save the recovery codes offline when they are shown. They are displayed only once.
- If both the authenticator and every recovery code are lost, there is no self-service reset; the owner must intervene directly.

## Signing out

Use the account controls to sign out. The current session is revoked. “Revoke all” ends every active session for the account.

## What is deliberately not here

- No public user registration.
- No password-reset email flow.
- No multi-user editorial approval queue.
- No permanent delete for most content.
- No full audit of every browser navigation away from an unsaved form.
