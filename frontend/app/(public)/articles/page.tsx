import { pageMetadata } from "@/lib/seo";
import { ArticleListing } from "@/components/public/article-pages";

export const instant = false;

export function generateMetadata() { return pageMetadata("Articles", "/articles"); }
export default async function Page({ searchParams }: {
  searchParams: Promise<{ page?: string; search?: string; category?: string; tag?: string }>;
}) {
  return <ArticleListing query={await searchParams} />;
}
