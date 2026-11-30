import type { Metadata } from "next";
import { NewsletterSuppression } from "@/components/admin/newsletter-suppression";

export const metadata: Metadata = { title: "Newsletter suppression" };

export default function Page() {
  return <NewsletterSuppression />;
}
