import type { Metadata } from "next";
import { SpeakingStudioPage } from "@/components/admin/speaking/speaking-library-pages";

export const metadata: Metadata = { title: "Speaking · Studio" };

export default function Route() {
  return <SpeakingStudioPage />;
}
