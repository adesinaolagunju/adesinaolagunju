import { cacheLife } from "next/cache";

/**
 * The current year, cached for about a day. It is part of the prerendered HTML, so the year shows without
 * JavaScript and the page stays static.
 */
export async function CopyrightYear() {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 86400, expire: 172800 });
  return <>{new Date().getFullYear()}</>;
}
