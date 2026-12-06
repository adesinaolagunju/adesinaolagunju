import type { Metadata } from "next";
import { GalleryPage } from "@/components/admin/gallery/gallery-page";

export const metadata: Metadata = { title: "Gallery · Studio" };

export default function GalleryRoute() {
  return <GalleryPage />;
}
