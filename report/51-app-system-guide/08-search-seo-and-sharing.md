# How people find and share the site

This covers on-site search, search-engine discovery, feeds, and link previews. It explains what the app provides and what the owner still has to do outside the app.

## On-site search

Visitors can use `/search` to find public content.

- Only published, approved, due content is returned.
- Drafts, archives, confidential records, private notes, and unconsented photos never appear.
- A search for something that exists only as a draft returns nothing — by design.

## Search engines: the basics

The app can produce the standard discovery files:

| Address | What it is |
| --- | --- |
| `/sitemap.xml` | An index of sitemaps. |
| `/sitemaps/pages.xml` | Public pages. |
| `/sitemaps/articles.xml` | Published articles. |
| `/sitemaps/projects.xml` | Public portfolio projects. |
| `/sitemaps/gallery.xml` | Consented public gallery entries. |
| `/robots.txt` | Crawler instructions. |
| `/feed.xml` | RSS feed. |
| `/feed.json` | JSON feed. |
| `/llms.txt`, `/llms-full.txt` | Curated public text for AI tools that choose to read it. |
| `/knowledge` | A public knowledge page built from published content. |

These include only public content. Scheduled, archived, private, confidential, unconsented, and `noindex` items are excluded.

**Robots rules are requests, not locks.** They do not protect private data. Real protection comes from the backend permission and publication rules.

## Canonical addresses

A **canonical URL** tells search engines which address is the official one.

- The site’s canonical origin comes from the configured public site URL.
- Articles can have an approved canonical override pointing to another domain (for example, a syndicated copy).
- Articles with an external canonical are excluded from this site’s sitemap.
- Changing the domain changes canonical URLs, structured data identifiers, social links, and search-console properties. Plan it deliberately.

## `noindex` and previews

- An article can be marked `noindex` so search engines are asked not to index it.
- Admin pages, previews, and private APIs are always treated as private and uncached.
- Preview responses are never public and never indexable.

## Structured identity and link previews

The app can describe the owner as a structured “Person” and articles/projects as structured works. This uses only published data.

- No ratings, prices, downloads, or claims are invented.
- Social preview images use published, public-ready media when available.
- A configurable default social image is not yet implemented; do not use private media as a workaround.
- Search engines may still choose not to show rich results.

## Portfolio classification (for better context)

In the portfolio editor, a project can be classified as a software application, website, web application, mobile application, open-source project, or other creative work. Optional application category and operating system fields should be filled only with approved facts. This affects structured data, not whether the project is public.

## What the owner must do outside the app

The app does not submit itself to search engines or guarantee indexing. With explicit owner approval and the approved domain:

1. Confirm the public site URL is the final HTTPS origin.
2. Deploy the site.
3. Verify the sitemap is reachable.
4. Add the site to the relevant search-engine consoles.
5. Submit the sitemap.
6. Validate structured data with the search engine’s tools.
7. Check real link previews on social platforms.
8. Monitor indexing and fix errors.

Do not change DNS, deploy, or submit URLs without explicit owner approval.

## What not to expect

- Search ranking.
- Guaranteed indexing.
- Rich results.
- AI services ingesting or citing the content.
- A complete sitemap for sites with more records than the documented caps (5,000 per type in the discovery API; feeds cap at 100 articles, and curated full text at 100 entries per type).
- Protection from crawlers based on `robots.txt` alone.
