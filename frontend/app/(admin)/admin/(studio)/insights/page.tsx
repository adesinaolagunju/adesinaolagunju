import type { Metadata } from "next";
import { InsightsList } from "@/components/admin/insights/insights-list";

export const metadata: Metadata = { title: "Insights · Studio" };

export default function InsightsRoute() {
  return <InsightsList />;
}
