import type { Metadata } from "next";
import { CareerEditor } from "@/components/admin/career-editor";
import { SingleProfile } from "@/components/admin/single-profile";

export const metadata: Metadata = { title: "Experience · Studio" };

export default function ExperienceRoute() {
  return <SingleProfile>{(id) => <CareerEditor id={id} />}</SingleProfile>;
}
