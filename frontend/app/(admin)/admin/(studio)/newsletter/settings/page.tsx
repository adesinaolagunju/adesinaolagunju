import type { Metadata } from "next";
import { NewsletterSettings } from "@/components/admin/newsletter-settings";

export const metadata: Metadata = { title: "Newsletter settings" };

export default function Page() {
  return <NewsletterSettings />;
}
