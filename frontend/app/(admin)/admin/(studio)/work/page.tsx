import type { Metadata } from "next";
import { WorkList } from "@/components/admin/work/work-list";

export const metadata: Metadata = { title: "Work · Studio" };

export default function WorkRoute() {
  return <WorkList />;
}
