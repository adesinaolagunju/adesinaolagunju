import type { Metadata } from "next";
import { TestimonialsEditor } from "@/components/admin/testimonials/testimonials-editor";

export const metadata: Metadata = { title: "Testimonials · Studio" };

export default function Route() {
  return <TestimonialsEditor />;
}
