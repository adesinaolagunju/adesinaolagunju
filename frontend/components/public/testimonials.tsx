import Image from "next/image";
import { safeMediaUrl } from "@/lib/career";
import { authorLine, type Testimonial } from "@/lib/testimonials";

function Avatar({ item }: { item: Testimonial }) {
  const src = item.photo ? safeMediaUrl(item.photo.url) : null;
  if (src && item.photo) {
    return <Image src={src} alt="" width={Math.min(item.photo.width, 96)} height={Math.min(item.photo.height, 96)} sizes="48px" className="testimonial-photo" />;
  }
  const initials = item.author_name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return <span className="testimonial-photo is-initials" aria-hidden="true">{initials}</span>;
}

/** One quote: the words, then who said it (their name links to their profile when given). */
export function TestimonialCard({ item }: { item: Testimonial }) {
  const role = authorLine(item);
  return <figure className="testimonial">
    <blockquote className="testimonial-quote"><p>{item.quote}</p></blockquote>
    <figcaption className="testimonial-author">
      <Avatar item={item} />
      <span className="grid">
        {item.author_url
          ? <a href={item.author_url} className="testimonial-name" target="_blank" rel="noopener noreferrer nofollow">{item.author_name}</a>
          : <span className="testimonial-name">{item.author_name}</span>}
        {(role || item.year) && <span className="testimonial-role">{[role, item.year].filter(Boolean).join(" · ")}</span>}
      </span>
    </figcaption>
  </figure>;
}

/** A titled group of testimonials, or nothing when there are none. */
export function TestimonialSection({ id, title, items, className = "" }: { id: string; title: string; items: Testimonial[]; className?: string }) {
  if (!items.length) return null;
  return <section aria-labelledby={id} className={className}>
    <h2 id={id} className="text-2xl font-semibold">{title}</h2>
    <div className="testimonial-grid">{items.map((item) => <TestimonialCard key={item.slug || item.author_name} item={item} />)}</div>
  </section>;
}
