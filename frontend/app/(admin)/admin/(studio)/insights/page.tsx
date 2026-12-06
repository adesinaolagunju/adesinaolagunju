import type { Metadata } from "next";
import { WritingList } from "@/components/admin/writing-list";

export const metadata: Metadata = { title: "Insights · Studio" };

export default function InsightsRoute() {
  return <WritingList />;
}
