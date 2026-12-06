import "server-only";

/**
 * Params for `generateStaticParams`. Every known slug is prebuilt; anything else renders on request and is
 * cached. With Cache Components an empty list is a build error, so when there are no slugs (or the backend
 * cannot answer during the build) one placeholder is returned. It contains a dot, which the slug validators
 * reject, so that page answers "could not be found" without a backend call.
 */
export function staticParams(slugs: readonly string[]): { slug: string }[] {
  const valid = [...new Set(slugs)].filter((slug) => /^[a-zA-Z0-9_-]{1,120}$/.test(slug)).slice(0, 500);
  return (valid.length ? valid : [".placeholder"]).map((slug) => ({ slug }));
}
