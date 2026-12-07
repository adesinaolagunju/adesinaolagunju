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
