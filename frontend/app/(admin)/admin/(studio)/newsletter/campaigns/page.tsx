import type { Metadata } from "next";
import { NewsletterCampaigns } from "@/components/admin/newsletter-campaigns";

export const metadata: Metadata = { title: "Newsletter campaigns" };

export default function Page() {
  return <NewsletterCampaigns />;
}
