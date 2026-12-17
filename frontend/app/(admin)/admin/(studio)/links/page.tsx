import type { Metadata } from "next";
import { LinksEditor } from "@/components/admin/links/links-editor";

export const metadata: Metadata = { title: "Links page · Studio" };

export default function Route() {
  return <LinksEditor />;
}
