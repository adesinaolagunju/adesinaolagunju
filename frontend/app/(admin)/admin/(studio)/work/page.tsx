import type { Metadata } from "next";
import { PortfolioEditor } from "@/components/admin/portfolio-editor";

export const metadata: Metadata = { title: "Work · Studio" };

export default function WorkRoute() {
  return <PortfolioEditor />;
}
