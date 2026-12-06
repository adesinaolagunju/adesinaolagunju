"use client";

import { useEffect, useRef } from "react";
import { slugify } from "@/lib/slug";
import { TextField } from "@/components/admin/ui/fields";

/**
 * The slug follows the title until the owner edits it. After a manual edit the title no longer changes the slug.
 * `manual` tells the parent whether the owner has taken over.
 */
export function SlugField({ title, value, manual, onChange, error }: {
  title: string; value: string; manual: boolean; error?: string;
  onChange: (value: string, manual: boolean) => void;
}) {
  const lastGenerated = useRef(value);
  useEffect(() => {
    if (manual) return;
    const next = slugify(title);
    if (next !== value) { lastGenerated.current = next; onChange(next, false); }
  }, [title, manual, value, onChange]);
  return <TextField label="Address (slug)" hint="Used in the page address. Generated from the title until you edit it."
    value={value} error={error} maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" required
    onChange={(event) => onChange(event.target.value, event.target.value !== slugify(title) || manual)} />;
}
