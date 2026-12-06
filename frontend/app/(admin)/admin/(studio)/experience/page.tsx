import type { Metadata } from "next";
import { ExperienceScreen } from "@/components/admin/profile-scoped";

export const metadata: Metadata = { title: "Experience · Studio" };

export default function ExperienceRoute() {
  return <ExperienceScreen />;
}
