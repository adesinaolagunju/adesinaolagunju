# Crawler feeds and public knowledge

Set `PUBLIC_SITE_URL` in Django and `NEXT_PUBLIC_SITE_URL` in Next.js to the same approved canonical origin, and set `SITE_PROFILE_SLUG` and `BACKEND_URL`. Django requires an absolute HTTP(S) origin without credentials, query, fragment or path; the owner should use HTTPS in production. Missing/invalid backend origin causes discovery-dependent routes to return 503. Review the canonical-origin preflight in `docs/seo-production.md` before deployment.

`GET /api/v1/public/discovery/<slug>` requires published approved profile and settings and returns only publication-filtered articles, non-confidential projects and consented public-ready gallery entries. Draft, archived, scheduled-future and noindex articles are excluded. The API caps each type at 5,000 records; feeds publish at most 100 articles and the curated full text at most 100 entries per type. These bounds are not pagination; sites exceeding them require additional work before claiming a complete sitemap.

`/sitemap.xml` is a sitemap index, with `/sitemaps/pages.xml`, `/sitemaps/articles.xml`, `/sitemaps/projects.xml` and `/sitemaps/gallery.xml`. Segments use absolute canonical URLs; external article canonical overrides are excluded from the site's sitemap. `/feed.xml` is RSS 2.0 and `/feed.json` is JSON Feed 1.1. `/knowledge`, `/llms.txt` and `/llms-full.txt` contain curated public data only. The optional `llms.txt` convention is not a standard guarantee that AI services will ingest, cite or train on the content.

## Crawler policy and owner decision

The owner has not supplied a training-use preference. Current robots policy preserves general public crawl access and explicitly permits `Googlebot`, `OAI-SearchBot` and `Claude-SearchBot` on public paths. Admin, APIs and newsletter paths are excluded in those groups and the wildcard group. This is a crawl directive, **not authentication or a security boundary**.

The wildcard also permits training crawlers on public paths: this is the existing default, not evidence of owner approval for training. The owner should decide explicitly whether to disallow `GPTBot`, `ClaudeBot`, and `Google-Extended` or retain the current behavior. OpenAI documents `OAI-SearchBot` for search and `GPTBot` for possible training, independently; Anthropic distinguishes `Claude-SearchBot`, `ClaudeBot` and user-triggered `Claude-User`; Google's `Google-Extended` token controls specified Gemini training and grounding uses without changing Google Search inclusion. Google notes that Google-Extended also covers grounding, so blocking it is not purely a training-only choice. User-triggered fetchers may not obey robots in the same manner. Rules cannot guarantee compliance by third parties.

Sources reviewed 29 November 2026:

- [OpenAI crawler overview](https://platform.openai.com/docs/bots)
- [Anthropic crawler policy](https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)
- [Google common crawlers and Google-Extended](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers)

Validate feeds and crawler behavior in an isolated or approved environment before deployment. The local smoke test `frontend/scripts/verify-discovery.py` requires `DISCOVERY_TEST_ORIGIN` to point to a running localhost fixture stack. Robots exclusions are not a substitute for backend authorization or noindex metadata.
