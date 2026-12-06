import { pageMetadata } from "@/lib/seo";
import { WritingContent } from "@/components/public/writing-pages";
import { getPublicWriting, type WritingQuery } from "@/lib/public-writing";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";

export const instant = false;

export function generateMetadata() { return pageMetadata("Writing", "/writing"); }

function first(value: string | string[] | undefined): string {
  const item = Array.isArray(value) ? value[0] : value;
  return typeof item === "string" ? item.trim().slice(0, 150) : "";
}

export default async function WritingRoute({ searchParams }: {
  searchParams: Promise<{ category?: string | string[]; tag?: string | string[]; search?: string | string[] }>;
}) {
  const values = await searchParams;
  const query: WritingQuery = { category: first(values.category), tag: first(values.tag), search: first(values.search) };
  const result = await readPublicOrUnavailable(getPublicWriting(query));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const data = result.data;
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    <WritingContent data={data} query={query} />
  </main>;
}
