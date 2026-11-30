import type { Metadata } from "next";
import { PortfolioEditor } from "@/components/admin/portfolio-editor";
export const metadata: Metadata = { title: "Portfolio · Studio" };

export default function PortfolioPage() {
  return <PortfolioEditor />;
}
