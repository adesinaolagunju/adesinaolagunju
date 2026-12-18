import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { getSiteCopy } from "@/lib/public-site";
import { LibraryPageView, libraryMetadataSource } from "@/components/public/speaking-library-pages";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getSiteCopy();
  return await libraryMetadataSource() ? pageMetadata(copy("library.title"), "/library", copy("library.intro")) : { title: "Library", robots: { index: false } };
}

export default function Page() {
  return <LibraryPageView />;
}
