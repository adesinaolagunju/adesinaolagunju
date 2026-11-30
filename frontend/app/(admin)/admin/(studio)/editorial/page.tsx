import type { Metadata } from "next";
import { EditorialEditor } from "@/components/admin/editorial-editor";
export const metadata: Metadata = { title: "Editorial · Studio" };
export default function Page() { return <EditorialEditor />; }
