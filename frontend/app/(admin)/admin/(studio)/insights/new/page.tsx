import type { Metadata } from "next";
import { InsightsEditor } from "@/components/admin/insights/insights-editor";

export const metadata: Metadata = { title: "New article · Studio" };

export default function NewArticleRoute() {
  return <InsightsEditor />;
}
