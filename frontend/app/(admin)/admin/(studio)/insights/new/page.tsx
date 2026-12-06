import type { Metadata } from "next";
import { WritingEditor } from "@/components/admin/writing-editor";

export const metadata: Metadata = { title: "New article · Studio" };

export default function NewArticleRoute() {
  return <WritingEditor />;
}
