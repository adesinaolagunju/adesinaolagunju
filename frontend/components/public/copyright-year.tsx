"use client";

import { useEffect, useState } from "react";

/**
 * The current year, filled in after mount. Static pages cannot read the clock at build time, so the year is
 * missing from the prerendered HTML and appears once the page is interactive.
 */
export function CopyrightYear() {
  const [year, setYear] = useState("");
  useEffect(() => setYear(String(new Date().getFullYear())), []);
  return <span suppressHydrationWarning>{year}</span>;
}
