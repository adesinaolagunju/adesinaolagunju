"use client";

import { useEffect } from "react";

/** Keeps client-rendered Studio routes descriptive for Next.js route announcements. */
export function useDocumentTitle(title: string) {
  useEffect(() => { document.title = `${title} · Studio`; }, [title]);
}
