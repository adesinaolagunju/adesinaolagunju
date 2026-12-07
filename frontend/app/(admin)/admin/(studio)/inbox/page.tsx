import type { Metadata } from "next";
import { InboxPage } from "@/components/admin/inbox/inbox-page";

export const metadata: Metadata = { title: "Inbox · Studio" };

export default function Page() {
  return <InboxPage />;
}
