import type { Faq } from "@/lib/extras";

/** Questions and answers as a native disclosure list: keyboard and screen-reader friendly, no JavaScript needed. */
export function FaqSection({ id, title, items, className = "" }: { id: string; title: string; items: Faq[]; className?: string }) {
  if (!items.length) return null;
  return <section aria-labelledby={id} className={className}>
    <h2 id={id} className="text-2xl font-semibold">{title}</h2>
    <div className="faq-list">{items.map((item) => <details key={item.question} className="faq-item">
      <summary className="faq-question">{item.question}</summary>
      <div className="faq-answer">{item.answer.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
    </details>)}</div>
  </section>;
}
