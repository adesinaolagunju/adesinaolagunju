import type { Metadata } from "next";
import { NewsletterDeliveryReports } from "@/components/admin/newsletter-deliveries";

export const metadata: Metadata = { title: "Newsletter delivery reports" };

export default function Page() {
  return <NewsletterDeliveryReports />;
}
