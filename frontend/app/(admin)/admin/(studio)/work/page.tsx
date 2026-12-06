import type { Metadata } from "next";
import { WorkScreen } from "@/components/admin/profile-scoped";

export const metadata: Metadata = { title: "Work · Studio" };

export default function WorkRoute() {
  return <WorkScreen />;
}
