import type { Metadata } from "next";
import { MoreContentPage } from "@/components/admin/more/more-content-page";

export const metadata: Metadata = { title: "More content · Studio" };

export default function Route() {
  return <MoreContentPage />;
}
