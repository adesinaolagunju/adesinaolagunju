import type { ReactNode } from "react";
import { NewsletterNav } from "@/components/admin/newsletter-nav";

export default function NewsletterLayout({ children }: { children: ReactNode }) {
  return <section className="newsletter-workspace">
    <NewsletterNav />
    <div className="newsletter-workspace-panel">{children}</div>
  </section>;
}
