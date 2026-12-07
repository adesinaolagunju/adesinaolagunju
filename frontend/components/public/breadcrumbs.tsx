import Link from "next/link";

/** Visible breadcrumbs. The last item is the current page (aria-current="page") and is not a link. */
export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return <nav aria-label="Breadcrumb" className="breadcrumbs">
    <ol>
      {items.map((item, index) => <li key={`${index}-${item.label}`}>
        {item.href && index < items.length - 1
          ? <Link href={item.href}>{item.label}</Link>
          : <span aria-current="page">{item.label}</span>}
      </li>)}
    </ol>
  </nav>;
}
