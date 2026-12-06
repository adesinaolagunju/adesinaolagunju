import { pageMetadata } from "@/lib/seo";
import { WritingContent } from "@/components/public/writing-pages";
import { getPublicWriting, type WritingQuery } from "@/lib/public-writing";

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
  const data = await getPublicWriting(query);
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    {data ? <WritingContent data={data} query={query} /> : <>
      <h1 className="text-3xl font-semibold">Writing</h1>
      <p className="ds-muted mt-4">No published articles are available right now.</p>
    </>}
  </main>;
}
