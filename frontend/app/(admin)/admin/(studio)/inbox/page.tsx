import type { Metadata } from "next";
import { ContactInbox } from "@/components/admin/contact-inbox";
export const metadata: Metadata = { title: "Inbox · Studio" };
export default function Page() { return <ContactInbox />; }
