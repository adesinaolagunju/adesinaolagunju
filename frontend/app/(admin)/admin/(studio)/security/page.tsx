import type { Metadata } from "next";
import { SecurityPanel } from "@/components/admin/security-panel";
export const metadata: Metadata = { title: "Security · Studio" };

export default function SecurityPage() {
  return <SecurityPanel />;
}
