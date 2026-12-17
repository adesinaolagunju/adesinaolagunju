import type { Metadata } from "next";
import { HomeLayoutPage } from "@/components/admin/site/home-layout-page";

export const metadata: Metadata = { title: "Home page · Studio" };

export default function HomePageRoute() {
  return <HomeLayoutPage />;
}
