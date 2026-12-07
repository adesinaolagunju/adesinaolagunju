# SEO in production

What the site publishes, and what the owner must set.

## Environment (values set in the deployment, never committed)

- `NEXT_PUBLIC_SITE_URL`: the public origin. Used for canonicals, sitemaps, robots.txt and Open Graph URLs.
- `PREVIEW_NOINDEX=1` (or the preview environment): every page is noindex and robots.txt disallows everything.
- `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`, `YANDEX_VERIFICATION`: the verification tokens from each
  search console. Only the names appear in `.env.example`.

## Crawl access

- `/robots.txt` allows the public site for every search, AI-training and AI-search crawler listed in
  `app/robots.ts`, and disallows `/admin`, `/api/` and `/search` for all of them.
- The Django API marks every `/api/v1/` response `X-Robots-Tag: noindex, nofollow`.

## Checking after a deploy

1. `curl -sI https://<site>/` returns 200 and `Content-Type: text/html`.
2. `curl -s https://<site>/robots.txt` lists every crawler group and the sitemap line.
3. `curl -sI https://<api-host>/api/v1/public/homepage` carries `X-Robots-Tag: noindex, nofollow`.

## Structured data, llms.txt and IndexNow (phase 8b)

- **Environment:** `INDEXNOW_KEY` (8–128 letters, digits or hyphens; names only in `frontend/.env.example`). Unset turns IndexNow off and `/indexnow-key.txt` returns 404.
- **JSON-LD:** WebSite on every page (search action, `en-GB`). The about page carries ProfilePage with a Person; articles BlogPosting; case studies CreativeWork; lists CollectionPage with ItemList; services Service; initiatives Organization, Course, Event (dated and located), VideoObject (with a YouTube id and date); photos ImageObject; experience WebPage. A property with no published data is omitted, never filled in.
- **Verified credentials only** appear in the Person's `hasCredential`, each with its verification URL.
- **The location** appears only when the owner turns on "show location".
- **llms.txt** and **llms-full.txt** are generated from published data. llms-full.txt is capped at 1.5 MB and ends with `(truncated)` when the cap is reached.
- **IndexNow** is sent after a successful Studio write, in the background (`after()`), with the item's URL, its list page, the topic or album, and the home page (at most 50). It is never sent from a preview or a local origin. Logs record the status code only.
- **Audit:** `npm run seo:audit -- --base https://<site>` checks every sitemap URL (status, title, description, canonical, robots, og:image, language, image alt text, JSON-LD, internal links). It writes `seo-audit.json` and `seo-audit.md` and exits 1 on any error.
- **Build guard:** `npm run build:e2e` sets every backend variable to the fixture and refuses a non-local backend. Use it for e2e builds, never a plain `npm run build` on a developer machine that has `.env.local`.
