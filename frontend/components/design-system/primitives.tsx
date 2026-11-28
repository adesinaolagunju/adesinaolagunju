import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import Link from "next/link";

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "green";
}) {
  return <button className={`ds-button ds-button-${variant} ${className}`} {...props} />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`ds-card ${className}`}>{children}</div>;
}

export function Field({ label, hint, error, id, ...props }: InputHTMLAttributes<HTMLInputElement> & {
  label: string; hint?: string; error?: string; id: string;
}) {
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return <div className="grid gap-2"><label className="ds-label" htmlFor={id}>{label}</label><input id={id} className="ds-input" aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...props} />{hint && <p id={`${id}-hint`} className="ds-muted text-sm">{hint}</p>}{error && <p id={`${id}-error`} className="text-sm font-medium text-red-700 dark:text-red-300" role="alert">{error}</p>}</div>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`ds-skeleton ${className}`} />;
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return <nav aria-label="Breadcrumb"><ol className="flex flex-wrap items-center gap-2 text-sm">{items.map((item, index) => <li key={`${item.label}-${index}`} className="flex items-center gap-2">{index > 0 && <span aria-hidden="true" className="ds-muted">/</span>}{item.href && index < items.length - 1 ? <Link className="ds-link" href={item.href}>{item.label}</Link> : <span aria-current={index === items.length - 1 ? "page" : undefined}>{item.label}</span>}</li>)}</ol></nav>;
}
