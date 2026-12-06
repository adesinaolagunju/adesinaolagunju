import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsPage } from "@/components/admin/settings-page";

export const metadata: Metadata = { title: "Settings · Studio" };

export default function SettingsRoute() {
  return <Suspense fallback={<p role="status">Loading settings…</p>}><SettingsPage /></Suspense>;
}
