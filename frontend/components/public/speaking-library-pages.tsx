import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BookOpen, Clock, Users } from "lucide-react";
import { safeMediaUrl } from "@/lib/career";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { getLibraryPage, getSpeakingPage } from "@/lib/public-speaking-library";
import { getSiteCopy } from "@/lib/public-site";
import { SHELVES, talkDate, type Book, type Talk } from "@/lib/speaking-library";
import { PublicUnavailable } from "@/components/public/public-states";
import { ConsentVideo } from "./consent-video";

function CopyLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  return href.startsWith("/") ? <Link href={href} className={className}>{children}</Link> : <a href={href} className={className}>{children}</a>;
}

function TalkItem({ item }: { item: Talk }) {
  const image = item.image ? safeMediaUrl(item.image.url) : null;
  const when = talkDate(item.date);
  return <li className="talk">
    <div className="talk-meta">{when && <time dateTime={item.date ?? undefined}>{when}</time>}{item.location && <span>{item.location}</span>}</div>
    <div className="grid gap-3">
      <h3 className="text-xl font-semibold">{item.url
        ? <a className="ds-link" href={item.url} target="_blank" rel="noopener noreferrer">{item.title}<span className="sr-only"> (opens in a new tab)</span></a>
        : item.title}</h3>
      {item.description && <p className="whitespace-pre-line">{item.description}</p>}
      {image && item.image && <Image src={image} alt={item.image.alt} width={Math.min(item.image.width, 960)} height={Math.min(item.image.height, 640)}
        sizes="(min-width: 768px) 40rem, 90vw" className="talk-image" />}
      {item.video_id && <ConsentVideo id={item.video_id} />}
    </div>
  </li>;
}

/** Where /speaking sends visitors while the page is switched off. Until R10 part 3 the address was a permanent redirect
 * there (Phase 5b), so old links keep working. */
export const SPEAKING_OFF_DESTINATION = "/initiatives#speaking";

/** Phase R10 part 3: /speaking. Topics, past talks (newest first) and an invitation. Until switched on, it redirects to the
 * Speaking section of Initiatives. */
export async function SpeakingPageView() {
  const result = await readPublicOrUnavailable(getSpeakingPage());
  if (!result.ok) {
    if ("unavailable" in result) return <PublicUnavailable />;
    redirect(SPEAKING_OFF_DESTINATION);
  }
  const page = result.data;
  const copy = await getSiteCopy();
  const invite = <CopyLink href={copy("speaking.cta_href")} className="ds-button ds-button-primary">{copy("speaking.cta_label")}</CopyLink>;
  return <main id="main-content" tabIndex={-1} className="ds-container py-16 sm:py-24">
    <header className="max-w-3xl">
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{copy("speaking.title")}</h1>
      <p className="editorial ds-muted mt-4 text-xl">{copy("speaking.intro")}</p>
      <p className="mt-6">{invite}</p>
    </header>
    {page.topics.length > 0 && <section aria-labelledby="speaking-topics" className="mt-16">
      <h2 id="speaking-topics" className="text-3xl font-semibold">{copy("speaking.topics_title")}</h2>
      <ul className="topic-grid mt-8">{page.topics.map((topic) => <li key={topic.title} className="topic-card">
        <h3 className="text-xl font-semibold">{topic.title}</h3>
        {topic.formats.length > 0 && <ul className="topic-formats" aria-label="Formats">{topic.formats.map((format) => <li key={format.key}>{format.label}</li>)}</ul>}
        {topic.summary && <p>{topic.summary}</p>}
        {(topic.duration || topic.audience) && <dl className="topic-facts">
          {topic.duration && <div><dt><Clock aria-hidden="true" size={16} /><span className="sr-only">Length</span></dt><dd>{topic.duration}</dd></div>}
          {topic.audience && <div><dt><Users aria-hidden="true" size={16} /><span className="sr-only">Audience</span></dt><dd>{topic.audience}</dd></div>}
        </dl>}
      </li>)}</ul>
    </section>}
    {page.talks.length > 0 && <section aria-labelledby="speaking-talks" className="mt-16">
      <h2 id="speaking-talks" className="text-3xl font-semibold">{copy("speaking.talks_title")}</h2>
      <ol className="talk-list mt-8">{page.talks.map((item) => <TalkItem key={item.slug || item.title} item={item} />)}</ol>
    </section>}
    {page.topics.length + page.talks.length === 0 && <p className="ds-muted mt-12">Topics and talks will appear here soon.</p>}
    {(page.topics.length > 0 || page.talks.length > 2) && <p className="mt-16">{invite}</p>}
  </main>;
}

function BookCard({ book }: { book: Book }) {
  const cover = book.cover ? safeMediaUrl(book.cover.url) : null;
  return <li className="book">
    {cover && book.cover
      ? <Image src={cover} alt="" width={Math.min(book.cover.width, 400)} height={Math.min(book.cover.height, 600)} sizes="8rem" className="book-cover" />
      : <span className="book-cover is-placeholder" aria-hidden="true"><BookOpen size={28} /></span>}
    <div className="grid content-start gap-1">
      <h3 className="font-semibold text-[color:var(--color-heading)]">{book.url
        ? <a className="ds-link" href={book.url} target="_blank" rel="noopener noreferrer">{book.title}<span className="sr-only"> (opens in a new tab)</span></a>
        : book.title}</h3>
      {book.author && <p className="ds-muted text-sm">{book.author}</p>}
      {book.note && <p className="mt-2 text-sm">{book.note}</p>}
    </div>
  </li>;
}

/** Phase R10 part 3: /library. Books by shelf (Reading now, Read, Want to read) and quotes. 404 until switched on. */
export async function LibraryPageView() {
  const result = await readPublicOrUnavailable(getLibraryPage());
  if (!result.ok) {
    if ("unavailable" in result) return <PublicUnavailable />;
    notFound();
  }
  const page = result.data;
  const copy = await getSiteCopy();
  const shelves = SHELVES.map((shelf) => ({ ...shelf, books: page.books.filter((book) => book.shelf === shelf.key) })).filter((shelf) => shelf.books.length);
  return <main id="main-content" tabIndex={-1} className="ds-container py-16 sm:py-24">
    <header className="max-w-3xl">
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{copy("library.title")}</h1>
      <p className="editorial ds-muted mt-4 text-xl">{copy("library.intro")}</p>
    </header>
    {shelves.map((shelf) => <section key={shelf.key} aria-labelledby={`shelf-${shelf.key}`} className="mt-16">
      <h2 id={`shelf-${shelf.key}`} className="text-3xl font-semibold">{shelf.title}</h2>
      <ul className="book-grid mt-8">{shelf.books.map((book) => <BookCard key={`${book.title}-${book.author}`} book={book} />)}</ul>
    </section>)}
    {page.quotes.length > 0 && <section aria-labelledby="library-quotes" className="mt-16">
      <h2 id="library-quotes" className="text-3xl font-semibold">{copy("library.quotes_title")}</h2>
      <div className="quote-list mt-8">{page.quotes.map((quote) => <figure key={quote.text} className="library-quote">
        <blockquote><p>{quote.text}</p></blockquote>
        {(quote.author || quote.source) && <figcaption>{[quote.author, quote.source].filter(Boolean).join(", ")}</figcaption>}
      </figure>)}</div>
    </section>}
    {shelves.length + page.quotes.length === 0 && <p className="ds-muted mt-12">Books and quotes will appear here soon.</p>}
  </main>;
}

export async function speakingMetadataSource() {
  try { return (await readPublicOrUnavailable(getSpeakingPage())).ok; } catch { return false; }
}

export async function libraryMetadataSource() {
  try { return (await readPublicOrUnavailable(getLibraryPage())).ok; } catch { return false; }
}
