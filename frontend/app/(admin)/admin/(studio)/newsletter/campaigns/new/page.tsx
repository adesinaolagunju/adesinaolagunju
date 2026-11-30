import type { Metadata } from "next";
import { NewsletterCampaignEditor } from "@/components/admin/newsletter-campaign-editor";

export const metadata: Metadata = { title: "New newsletter campaign" };

export default function Page() {
  return <NewsletterCampaignEditor />;
}
