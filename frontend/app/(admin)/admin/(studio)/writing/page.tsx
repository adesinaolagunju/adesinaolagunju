import type { Metadata } from "next";
import { WritingList } from "@/components/admin/writing-list";

export const metadata: Metadata = { title: "Writing · Studio" };

export default function WritingListRoute() {
  return <WritingList />;
}
