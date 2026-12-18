import type { Metadata } from "next";
import { LibraryStudioPage } from "@/components/admin/speaking/speaking-library-pages";

export const metadata: Metadata = { title: "Library · Studio" };

export default function Route() {
  return <LibraryStudioPage />;
}
