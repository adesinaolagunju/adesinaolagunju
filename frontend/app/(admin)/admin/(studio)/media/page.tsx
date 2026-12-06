import type { Metadata } from "next";
import { MediaPage } from "@/components/admin/media-page";

export const metadata: Metadata = { title: "Media · Studio" };

export default function MediaRoute() {
  return <MediaPage />;
}
