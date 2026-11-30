import type { Metadata } from "next";
import { NewsletterSubscribers } from "@/components/admin/newsletter-subscribers";

export const metadata: Metadata = { title: "Newsletter subscribers" };

export default function Page() {
  return <NewsletterSubscribers />;
}
