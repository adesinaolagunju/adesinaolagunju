import Link from "next/link";

export default function NotFound() {
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-20"><p className="text-xs font-bold uppercase tracking-widest ds-muted">404</p><h1 className="mt-4 text-3xl font-semibold">Page not found.</h1><p className="ds-muted mt-4">The page may have moved or is not available.</p><Link href="/" className="ds-button ds-button-primary mt-6">Return home</Link></main>;
}
