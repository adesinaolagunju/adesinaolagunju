import type { Metadata } from "next";
import { GalleryEditor } from "@/components/admin/gallery-editor";
export const metadata: Metadata = { title: "Gallery · Studio" };
export default function Page() { return <GalleryEditor />; }
