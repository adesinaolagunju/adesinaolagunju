/** Article dates for display and metadata. Pure (no server-only reads), so it is unit tested. */
/** The "Updated" date of an article: its updated_at when that is more than one day after publishing, else null. */
export function articleUpdatedAt(article: { published_at: string | null; updated_at?: string | null }): string | null {
  if (!article.published_at || !article.updated_at) return null;
  const published = Date.parse(article.published_at);
  const updated = Date.parse(article.updated_at);
  if (Number.isNaN(published) || Number.isNaN(updated)) return null;
  return updated - published > 86_400_000 ? article.updated_at : null;
}
