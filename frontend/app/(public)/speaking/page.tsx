import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { getSiteCopy } from "@/lib/public-site";
import { SpeakingPageView, speakingMetadataSource } from "@/components/public/speaking-library-pages";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getSiteCopy();
  return await speakingMetadataSource() ? pageMetadata(copy("speaking.title"), "/speaking", copy("speaking.intro")) : { title: "Speaking", robots: { index: false } };
}

export default function Page() {
  return <SpeakingPageView />;
}
