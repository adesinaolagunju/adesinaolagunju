import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewsletterCampaignEditor } from "@/components/admin/newsletter-campaign-editor";

export const metadata: Metadata = { title: "Edit newsletter campaign" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  return <NewsletterCampaignEditor id={Number(id)} />;
}
