import { safeExternalUrl } from "@/lib/career";
import { getEditorial } from "@/lib/public-editorial";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";

export async function EditorialPage({ kind }: { kind: "influences" | "services" }) {
  const result = await readPublicOrUnavailable(getEditorial(kind));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const items = result.data;
  const title = kind === "influences" ? "Influences" : "Professional services";
  return <main id="main-content" tabIndex={-1} className="ds-container editorial-page">
    <header><p className="editorial-kicker">{kind === "influences" ? "Ideas and learning" : "Work together"}</p>
      <h1>{title}</h1>
      <p className="editorial-intro">{kind === "influences" ? "Books and contributions that inform my work." :
        "Explore the services currently shared here."}</p></header>
    {items.length === 0 && <p className="ds-muted mt-8">No {kind} are published yet.</p>}
    {!!items.length && <div className="editorial-grid">{items.map((item) => {
      const link = safeExternalUrl(item.public_url);
      const book = safeExternalUrl(item.book_url);
      const enquiry = item.available ? safeExternalUrl(item.enquiry_url) : null;
      return <article key={item.slug} className="editorial-profile">
        {item.category && <p className="editorial-kicker">{item.category}</p>}
        <h2>{item.name}</h2>
        {item.contribution && <p className="editorial-copy">{item.contribution}</p>}
        {kind === "influences" && item.book_title && <p className="editorial-book"><span>Book reference: </span>
          {book ? <a href={book} className="ds-link" target="_blank" rel="noopener noreferrer">{item.book_title}</a> : item.book_title}</p>}
        {link && <a href={link} className="ds-link" target="_blank" rel="noopener noreferrer">Public reference<span className="sr-only"> for {item.name}</span></a>}
        {kind === "services" && <p className="ds-muted text-sm">{item.available ? "Available for enquiries" : "Not currently available"}</p>}
        {enquiry && <a className="ds-button ds-button-primary" href={enquiry} target="_blank" rel="noopener noreferrer">Enquire about {item.name}</a>}
      </article>;
    })}</div>}
  </main>;
}
