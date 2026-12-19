/** Joins class names, skipping empty values: `cn("ui-card", active && "is-active", className)`. */
export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}
