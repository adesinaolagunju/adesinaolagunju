/**
 * Cache tags for public `'use cache'` reads. Every cached public read carries
 * `all`; the collection tags narrow what a Studio write has to expire.
 *
 * A cached function does not re-run its inner cached functions on a hit, so each
 * function lists every tag it depends on (for example `site` even when it reads
 * the site through `getPublicSite`).
 */
export const PUBLIC_TAGS = {
  /** Expired by profile, settings, social links and media visibility writes. */
  all: "public:all",
  site: "public:site",
  identity: "public:identity",
  career: "public:career",
  portfolio: "public:portfolio",
  articles: "public:articles",
  /** Topic pages and the topic list. */
  topics: "public:topics",
  /** Album pages and the album list. */
  albums: "public:albums",
  gallery: "public:gallery",
  professional: "public:professional",
  editorial: "public:editorial",
  /** The published theme (colours and fonts). Theme writes also expire `all`, because every page shows it. */
  theme: "public:theme",
  /** The home page layout (Studio ▸ Site ▸ Home page). */
  home: "public:home",
  /** Now, Uses and Press kit (Studio ▸ Site ▸ Pages). */
  pages: "public:pages",
  /** Feeds, sitemaps and llms documents: expired by any write that changes a record they list. */
  discovery: "public:discovery",
} as const;

export type PublicTag = (typeof PUBLIC_TAGS)[keyof typeof PUBLIC_TAGS];

/** The cache profile used by every public read. Defined in next.config.ts. */
export const PUBLIC_CACHE_PROFILE = "public" as const;
