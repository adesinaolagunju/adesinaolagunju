import { ArticleListing } from "@/components/public/article-pages";
import { pageMetadata } from "@/lib/seo";
export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const label = slug.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  return pageMetadata(`${label} articles`, `/articles/category/${encodeURIComponent(slug)}`);
}
export default async function Page({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string; search?: string }>;
}) {
  return <ArticleListing kind="category" slug={(await params).slug} query={await searchParams} />;
}
