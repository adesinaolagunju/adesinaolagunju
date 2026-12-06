import type { Metadata } from "next";
import { Dashboard } from "@/components/admin/dashboard";

export const metadata: Metadata = { title: "Dashboard · Studio" };

export default function DashboardRoute() {
  return <Dashboard />;
}
