import type { Metadata } from "next";
import { Suspense } from "react";
export const metadata: Metadata = { title: "Design system · Studio" };
import { cookies } from "next/headers";
import { authRequest } from "@/lib/admin-auth";
import { Breadcrumbs, Button, Card, Field, Skeleton } from "@/components/design-system/primitives";
import { ExampleDialog, Reveal, Tabs } from "@/components/design-system/interactive";

async function Showcase() {
  const access = (await cookies()).get("admin_access")?.value;
  const response = access ? await authRequest("me", undefined, access) : null;
  if (!response?.ok) return <p className="ds-muted">An active administrator session is required to view this internal showcase.</p>;

  return <Reveal><div className="space-y-12">
    <header className="space-y-5">
      <Breadcrumbs items={[{ label: "Admin", href: "/admin/dashboard" }, { label: "Design system" }]} />
      <p className="text-xs font-bold uppercase tracking-[0.18em] ds-muted">Internal reference / 01</p>
      <div className="flex flex-wrap items-end justify-between gap-5"><div><h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">A composed visual language.</h1><p className="editorial mt-3 text-xl ds-muted">Clarity, confidence and considered detail.</p></div><span aria-hidden="true" className="h-1 w-20 rounded-full" style={{ background: "var(--brand-gold)" }} /></div>
      <p className="ds-prose ds-muted">A practical collection of foundations and patterns. This page is a component demonstration, not published site content.</p>
    </header>

    <section aria-labelledby="foundations-title" className="space-y-5"><div><p className="text-xs font-bold uppercase tracking-[0.16em] ds-muted">01 / Foundations</p><h2 id="foundations-title" className="mt-2 text-2xl font-semibold">Colour and typography</h2></div>
      <div className="ds-grid">{[
        ["Presidential Navy", "#14213D", "var(--brand-navy)"],
        ["Green", "#167D4B", "var(--brand-green)"],
        ["Gold", "#E5B45A", "var(--brand-gold)"],
        ["Soft White", "#FAFAF7", "var(--brand-white)"],
        ["Graphite", "#252A32", "var(--brand-graphite)"],
      ].map(([name, hex, color]) => <div key={name} className="col-span-2 md:col-span-2"><div className="h-20 rounded-lg border" style={{ background: color, borderColor: "var(--border)" }} /><p className="mt-2 text-sm font-semibold">{name}</p><p className="ds-muted text-xs">{hex}</p></div>)}</div>
      <div className="ds-grid"><Card className="col-span-4 md:col-span-4"><p className="ds-muted text-xs uppercase tracking-widest">Montserrat / headings</p><h3 className="mt-4 text-2xl font-semibold">Purpose in every detail.</h3></Card><Card className="col-span-4 md:col-span-4"><p className="ds-muted text-xs uppercase tracking-widest">Inter / interface</p><p className="mt-4 text-base leading-7">Clear information makes thoughtful decisions easier.</p></Card><Card className="col-span-4 md:col-span-4"><p className="ds-muted text-xs uppercase tracking-widest">Playfair Display / editorial</p><p className="editorial mt-4 text-2xl">A lasting impression.</p></Card></div>
    </section>

    <section aria-labelledby="components-title" className="space-y-5"><div><p className="text-xs font-bold uppercase tracking-[0.16em] ds-muted">02 / Components</p><h2 id="components-title" className="mt-2 text-2xl font-semibold">Useful by design</h2></div>
      <div className="ds-grid"><Card className="col-span-4 space-y-5 md:col-span-6"><h3 className="font-semibold">Actions and fields</h3><div className="flex flex-wrap gap-3"><Button type="button">Primary action</Button><Button type="button" variant="green">Confirm</Button><Button type="button" variant="secondary">Secondary</Button></div><Field id="showcase-name" label="Example field" hint="Helper text stays close to the control." placeholder="Enter a value" /><ExampleDialog /></Card>
      <Card className="col-span-4 space-y-5 md:col-span-6"><h3 className="font-semibold">Navigation and feedback</h3><Tabs items={[{ label: "Overview", content: "A simple panel with room for useful context." }, { label: "Details", content: "Keyboard users can navigate tabs with the arrow keys." }]} /><div aria-label="Loading example" role="status" className="space-y-3"><span className="sr-only">Loading example</span><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-4/5" /></div></Card></div>
    </section>
  </div></Reveal>;
}

export default function DesignSystemPage() {
  return <main className="ds-container flex-1 py-10 sm:py-16"><Suspense fallback={<p role="status">Loading showcase…</p>}><Showcase /></Suspense></main>;
}
