# Launch runbook

For the owner. Follow the numbered steps in order. Each step says how to check it worked, and how to undo it.
Nothing here runs by itself: every step is done by you, in the Render, Vercel, GitHub, Search Console and Bing
dashboards. Commands are run from the repository, in a terminal, on your own computer.

Words used below:
- **Backend** = the Django API on Render (`render.yaml`).
- **Site** = the Next.js public site and the Studio (admin) on Vercel.
- **Production database** = the PostgreSQL database the backend uses on Render. It is still a development database
  until you launch; treat it as the real one anyway.

Never paste a secret (a key, a password, a database URL) into a chat, an issue, a commit or a file in this repository.

---

## 1. Back up the database

Why: the migrations run on every backend start (see step 3). Some of them remove data. A dump is your way back.

1. Get the database URL from the Render dashboard (the database's "Connections" panel, the external URL). Do not write
   it down anywhere; copy it straight into the command.
2. In a terminal, run (replace the URL; you need PostgreSQL 16 or newer client tools):

   ```
   pg_dump -Fc --no-owner --no-acl -f launch-backup-$(date +%Y%m%d-%H%M).dump "postgresql://USER:PASSWORD@HOST:PORT/DBNAME"
   ```

3. Keep the file somewhere safe that is not this repository (an encrypted drive, a password manager's file store).

**Check it worked:** `pg_restore --list launch-backup-*.dump | head` prints a table of contents (not an error). The file
is not empty: `ls -lh launch-backup-*.dump` shows a size of several kilobytes or more.

**Undo:** not applicable (a backup does nothing to the database). To use it, see *Rollback: restore the database*.

---

## 2. Merge the restructure into `main` through a pull request

1. On GitHub, open a pull request from `restructure/phase-9a-launch-prep` into `main`. Do not merge a branch into
   `main` by hand; the pull request is the record.
2. Wait for both CI jobs to finish green: **Backend regression** and **Frontend regression**. The first run on GitHub
   can fail for reasons that never ran here (see the list in report 17, "What to watch on the first GitHub run").
   Read the failing step's log before changing anything.
3. Merge the pull request (squash or merge commit; either is fine).

**Check it worked:** `main` shows the merged commit, and both CI jobs passed on that commit.

**Undo:** on GitHub, use *Revert* on the merged pull request. That creates a new commit; it does not rewrite history.
Vercel and Render deploy from the branch they are linked to, so check their settings before reverting (step 3).

---

## 3. Backend on Render: set the variables, deploy, confirm migrations

1. In Render, open the Blueprint (or the `portfolio-api-staging` service, or the service you renamed it to).
   Sync the Blueprint from `render.yaml` if you have not already. Do not rename the service unless you mean to:
   a new name is a new service with a new URL.
2. Set every variable marked `sync: false` in `render.yaml` in the **Environment** tab. Use values from your password
   manager. The list, and what each one means, is in `render.yaml` and `backend/.env.example` (names only; that file
   holds no values). The most important:
   - `SECRET_KEY`, `JWT_SIGNING_KEY`, `INTERNAL_AUTH_SECRET`: 50 or more characters, all different. Generate each one
     fresh (for example `python -c "import secrets; print(secrets.token_urlsafe(48))"`). `INTERNAL_AUTH_SECRET` must
     also be set in Vercel (step 4), with the same value.
   - `DATABASE_URL`: the production database URL.
   - `ALLOWED_HOSTS`: the API host only (for example `api.example.com`).
   - `CSRF_TRUSTED_ORIGINS`: the Studio origin, `https://` and no path.
   - `PUBLIC_SITE_URL`: the public site origin, `https://` and no path.
   - `SITE_PROFILE_SLUG`: the slug of your published profile.
   - `ANALYTICS_INGEST_SECRET`: only if you turn analytics on (`ANALYTICS_ENABLED` is `False` in `render.yaml`).
   - Cloudinary (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`), `RESEND_API_KEY`,
     `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`.
4. **Before the first deploy with the new code**, run the read-only report from phase 4. The command exists only in
   this branch, so run it on **your computer**, in the `backend/` folder of this branch, with the production URL in
   an environment variable for that one command (it writes nothing; do not put the URL in any file):

   ```
   cd backend
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DBNAME" python manage.py report_visibility_migration
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DBNAME" python manage.py showmigrations core | tail -5
   ```

   Keep the counts it prints. Check them before you go on: count (a2) is the gallery entries that the migration demotes
   to draft because they have no consent. If that number is more than you expect, stop and fix the consent data first.
4. Deploy. In Render, use **Manual Deploy → Deploy latest commit** (auto-deploy is off by design).
The start command runs `python manage.py migrate --noinput` first, then gunicorn. You should see the
   migrations applied (or "No migrations to apply" on a second deploy). Migrations `0028` (drops the newsletter data),
   `0029` and `0030` run on this deploy: step 1 is your protection.

**Check it worked:**
- In the Render **Shell** for the service, `python manage.py showmigrations core | tail -5` shows `[X]` for the newest migrations.
- `curl -s https://API_HOST/api/v1/health/ready` returns HTTP 200 (`curl -sI` shows the status line).
- `curl -sI https://API_HOST/api/v1/health/ready` includes `x-robots-tag: noindex, nofollow`.
- `curl -s https://API_HOST/robots.txt` prints `User-agent: *` and `Disallow: /`.
- The Render log has no `ImproperlyConfigured` line.

**Undo:** in Render, open **Deploys**, choose the previous successful deploy and use **Rollback**. A rollback does not
undo migrations. If a migration itself is the problem, see *Rollback: restore the database*.

---

## 4. Vercel: set the variables, deploy a Preview, check it

Set the variables in Vercel under **Project → Settings → Environment Variables**. The table below says what goes in
Production and what goes in Preview. Mark the server-only variables as *Sensitive* in Vercel. Never give a variable
the `NEXT_PUBLIC_` prefix unless the table says it is public.

| Variable | Production | Preview | Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://YOUR-DOMAIN` (the one you choose in step 5) | `https://YOUR-DOMAIN` | Public. `https`, no path. The build fails without it. Previews use the same value: they are noindex, so their canonicals do not matter. |
| `BACKEND_URL` | `https://API_HOST` | `https://API_HOST` (the same API), or a separate staging API if you have one | Server-only. A preview on the production API can change production data through the Studio. A staging API is safer. |
| `PUBLIC_BACKEND_URL` | leave **unset** (it then uses `BACKEND_URL`) | leave **unset** | Setting a different value sends Studio media uploads to that other origin (phase 4 unsure item 12). |
| `INTERNAL_AUTH_SECRET` | the same value as Render's | the same value as Render's (for the API the preview uses) | Server-only. Must match the backend exactly. |
| `SITE_PROFILE_SLUG` | your profile slug | the same | Server-only. The build and requests fail without it. |
| `CLOUDINARY_CLOUD_NAME` | your cloud name | the same | Server-only copy. |
| `NEXT_PUBLIC_MEDIA_CLOUD_NAME` | your cloud name | the same | Public. Used to build image URLs. |
| `ANALYTICS_INGEST_SECRET` | the same as Render's | the same | Server-only. Only if analytics is on. |
| `GOOGLE_SITE_VERIFICATION` | the token from Search Console (step 7) | leave empty | Public. Empty is fine until step 7. |
| `BING_SITE_VERIFICATION` | the token from Bing (step 8), or empty | leave empty | Public. |
| `YANDEX_VERIFICATION` | the token, or empty | leave empty | Public. |
| `INDEXNOW_KEY` | the key from step 8 | leave empty | 8–128 letters, digits or hyphens. Previews never send IndexNow even if this is set. |
| `PREVIEW_NOINDEX` | leave **unset** | `1` (recommended) | Vercel's own preview detection is on regardless; this adds a second switch. |
| `PUBLIC_UPSTREAM_TIMEOUT_MS` | optional, e.g. `15000` if the free Render API takes long to wake | the same, optional | Milliseconds. Default 10000. |
| `STUDIO_UPSTREAM_TIMEOUT_MS`, `AUTH_UPSTREAM_TIMEOUT_MS` | optional | optional | Defaults are fine for the free plan. |
| `SKIP_BACKEND_WAIT` | **never set** | **never set** | Production builds refuse it (`npm run preflight:deploy`). |

Also check **vercel.json**: the build command must be `npm run preflight:canonical && npm run preflight:deploy && npm run build`.
`npm run build` runs the backend wait first (the `prebuild` step), so a build waits for a sleeping Render API.

Then deploy a Preview (open a pull request, or use **Deployments → Redeploy** for a non-production branch):

1. Confirm the Preview loads: open the preview URL in a browser. If Vercel asks for a password, that is **Deployment
   Protection**. Create a bypass token (Vercel: *Settings → Deployment Protection → Protection Bypass for Automation*)
   and keep it for the next commands.
2. Run the smoke test against the preview (it checks the preview is noindex):

   ```
   cd frontend
   npm run smoke -- --base https://PREVIEW-URL --api https://API_HOST --preview [--bypass-token TOKEN]
   ```

   Every line should say PASS (SKIP lines are allowed: they mean nothing is published yet, or the résumé is off).
3. Run the SEO audit against the preview:

   ```
   npm run seo:audit -- --base https://PREVIEW-URL --preview [--bypass-token TOKEN]
   ```

   It writes `report/70-current-state-audit/assets/phase-8b/seo-audit.md`. Read the summary. "0 errors" is the goal.
   Noindex is expected on a preview, so it is not an error here.
4. Run Lighthouse against the preview (three runs per page, median; targets from phase 7c):

   ```
   node tests/e2e/lighthouse.mjs --base https://PREVIEW-URL --bypass-token TOKEN / /about /work /insights /gallery
   ```

   Phase 7c missed the speed targets on mobile. Expect the same unless the client work has changed; the numbers are
   the decision input, not a pass or fail for launch. Gallery layout shift was once 0.177 in a 7c run: note it if it
   shows again.
5. Check the real images and the real content:
   - Publish a real article **with a cover image**. Open its page in a browser, open the developer tools, and check
     the cover's image address: it should be a `res.cloudinary.com` address with `f_auto` and `q_auto` in it.
   - Share that article's address in a link preview tool (for example the Facebook Sharing Debugger or the LinkedIn
     Post Inspector). The preview image should be the cover cropped to a wide 1200×630 card.
   - Change an article's title in the Studio, reload the public page within a minute. The new title must show. This
     checks the cache refresh (phase 4 unsure item 5 and phase 6 unsure item 1: the cache handler has not been seen on Vercel).
   - Change one media item's visibility in the Studio (for example from public to private) and check the asset in the
     Cloudinary console (phase 4 unsure item 1: the rename was only tested against mocks). Change it back.
6. Enter real content in the Studio on the preview (your profile, one published article, one case study, one photo).
   Open the public pages on your phone and on a desktop browser. Read the text; click the navigation; check the
   images load.

**Check it worked:** every smoke line passes; the SEO audit has no errors; the Studio saves and the public page shows
the change within a minute; the cover's address uses Cloudinary's transformations; the link preview shows the cover.

**Undo:** delete the test content in the Studio. A preview deployment can be deleted in Vercel (*Deployments*).

---

## 5. Promote to Production and set the domain

1. In Vercel, promote the verified Preview to Production (**Deployments → ⋯ → Promote to Production**), or deploy the
   `main` branch.
2. **Settings → Domains**: add your domain. Choose one canonical host: apex (`example.com`) or `www.example.com`.
   Add the other one and set it to **redirect** to the canonical host (Vercel does this when you add both).
   `NEXT_PUBLIC_SITE_URL` in step 4 must be exactly the canonical host you chose.
3. Point DNS as Vercel tells you (an `A` record for the apex, a `CNAME` for `www`). DNS can take hours.
4. Wait for the Vercel domain status to show *Valid Configuration* and a certificate issued.

**Check it worked:**
- `curl -sI https://example.com/` shows a 200 or a single 308 to your canonical host, and `strict-transport-security` in
  the headers.
- `curl -sI http://example.com/` redirects to `https://`.
- The other host (`www` or apex) redirects to the canonical one in one step.

**Undo:** in Vercel, remove the domain, or use *Promote* to make an earlier production deployment current again.

---

## 6. Smoke and audit against production (no `--preview`)

```
npm run smoke -- --base https://YOUR-DOMAIN --api https://API_HOST
npm run seo:audit -- --base https://YOUR-DOMAIN
```

**Check it worked:** the smoke table has no FAIL, and the robots lines show the crawler groups and the sitemap line.
The SEO audit has 0 errors.

**Undo:** redeploy the previous production deployment (see *Rollback: the site*).

---

## 7. Google Search Console

1. In Search Console, add a property. Use a **Domain** property (verified by a DNS TXT record from your DNS
   provider) if you can. Otherwise use a **URL-prefix** property (`https://YOUR-DOMAIN`) and verify it with the
   `GOOGLE_SITE_VERIFICATION` token: copy the token into Vercel Production, redeploy, and press *Verify*.
2. **Sitemaps**: submit `https://YOUR-DOMAIN/sitemap.xml`.
3. **URL Inspection**: request indexing for `/`, `/about`, `/work` and `/insights`.

**Check it worked:** the sitemap shows *Success* with a count close to the number of published pages (run
`curl -s https://YOUR-DOMAIN/sitemap.xml` and count the `<sitemap>` lines, then open each child). URL Inspection says
*URL is on Google* or *Crawled* within a few days.

**Undo:** remove the sitemap in *Sitemaps*. Indexing requests cannot be withdrawn; use *Removals* only if a page must
leave the index, and note that it hides the page for about six months.

---

## 8. Bing Webmaster Tools and IndexNow

1. In Bing Webmaster Tools, **import from Search Console** (fastest) or verify with `BING_SITE_VERIFICATION`
   (the same process as step 7).
2. **Sitemaps**: submit `https://YOUR-DOMAIN/sitemap.xml`.
3. **IndexNow key**: generate a key (letters, digits and hyphens, 8–128 characters; for example
   `python -c "import secrets; print(secrets.token_hex(16))"`). Put it in Vercel **Production** as `INDEXNOW_KEY`
   and redeploy. Leave it empty on Preview.
4. Check the key file: `curl -s https://YOUR-DOMAIN/indexnow-key.txt` prints exactly the key, and nothing else.
5. Publish a small real update in the Studio (edit a sentence in a published article). Within a few minutes the
   Vercel log shows `indexnow_submitted` with status `200` or `202` (the engines accept a notice with either).
   Bing's *URL submission* history then lists the URL.

**Check it worked:** the key file matches; the log line shows 200 or 202; Bing lists the submitted URL.

**Undo:** remove `INDEXNOW_KEY` from Vercel Production and redeploy. The key file then returns 404 and nothing is sent.

---

## 9. Uptime monitor

Create a free monitor (UptimeRobot, Better Stack or similar) on `https://API_HOST/api/v1/health/ready`, checking every
5–10 minutes. Add a second monitor on `https://YOUR-DOMAIN/`.

**Check it worked:** the monitor shows *up* for an hour. Stop the Render service on purpose once (Render: *Suspend*),
see the alert, then resume it. Only do this when the site has no visitors.

**Undo:** delete the monitor.

---

## 10. After two to four weeks

1. Run the Google Rich Results Test (search.google.com/test/rich-results) on `/about`, `/initiatives` and one case
   study. Structured data for events, videos, courses and credentials appears only when you have published that data
   (phase 8b unsure item 3). Fix any error it reports on the data, not in the code.
2. Search Console: **Pages** (indexing) report. Expect "Crawled, currently not indexed" for a few pages early on; read
   the reasons before changing anything. **Core Web Vitals** report: look at the mobile numbers.
3. Bing: **Sitemaps** and **Index Explorer**.
4. Read the Render and Vercel logs for `public_read_unavailable` or `indexnow_failed` lines. A few are normal (the
   free Render API sleeps); a steady stream means the API needs a paid plan or a longer timeout.
5. The first real backend outage: if the Render API sleeps or fails, visit a few public pages. They must show the
   outage message (not a blank page, not a 500). If a page stalls for more than a few seconds, record which one and
   the time (phase 5 unsure item 3: prerendered gallery and portfolio pages were seen to stall during an outage in
   testing). Tell your developer before changing timeouts.
6. Check the llms-full size on your real archive: `curl -s https://YOUR-DOMAIN/llms-full.txt | wc -c` must be under
   1500000. A file at the cap ends with `(truncated)` (phase 8b unsure item 9).
7. Consider HSTS preload (`SECURE_HSTS_PRELOAD` on Render) **only** after the domain is final and you accept that it
   cannot be undone quickly.

---

## Rollback

### The site (Vercel)
Vercel → **Deployments** → choose the last good production deployment → **⋯ → Promote to Production**. This takes
seconds and does not touch the database. Then run `npm run smoke -- --base https://YOUR-DOMAIN --api https://API_HOST`.

### The backend (Render)
Render → the service → **Deploys** → the last good deploy → **Rollback**. Migrations already applied stay applied. If the
new code needs the new schema and the old code does not, a rollback can break the site: restore the database (below)
or roll forward with a fix.

### The database
1. Stop writes first: in Render, suspend the backend service.
2. Restore the dump from step 1 **into a new, empty database first**, to check it:

   ```
   createdb restore_check
   pg_restore --no-owner --no-acl -d "postgresql://USER:PASSWORD@HOST:PORT/restore_check" launch-backup-YYYYMMDD-HHMM.dump
   ```

   Check a few rows (your profile, an article) with `psql`.
3. Only then restore over the production database (`pg_restore --clean --if-exists -d <production URL> <dump>`),
   or point `DATABASE_URL` at the restored database.
4. Resume the backend service and run the smoke test.

Restores lose everything written after the dump. Tell yourself that before you start.
