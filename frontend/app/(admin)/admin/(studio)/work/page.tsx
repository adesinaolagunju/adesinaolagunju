import type { Metadata } from "next";
import { PortfolioEditor } from "@/components/admin/portfolio-editor";
import { SingleProfile } from "@/components/admin/single-profile";

export const metadata: Metadata = { title: "Work · Studio" };

export default function WorkRoute() {
  return <SingleProfile>{(id) => <PortfolioEditor id={id} />}</SingleProfile>;
}
