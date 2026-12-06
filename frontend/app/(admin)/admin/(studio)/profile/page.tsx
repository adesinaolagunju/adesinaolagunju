import type { Metadata } from "next";
import { ProfilePage } from "@/components/admin/profile-page";

export const metadata: Metadata = { title: "Profile · Studio" };

export default function ProfileRoute() {
  return <ProfilePage />;
}
