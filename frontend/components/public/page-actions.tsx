"use client";

import { Check, Link2, Printer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";

/** Print (the page has a print stylesheet) and Copy link, for the Experience page (phase R7). */
export function PageActions({ printLabel, copyLabel }: { printLabel: string; copyLabel: string }) {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href.split("#")[0]);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
    window.setTimeout(() => setCopied("idle"), 4000);
  }
  return <>
    <Button variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" size={18} />{printLabel}</Button>
    <Button variant="outline" onClick={copy}>
      {copied === "done" ? <Check aria-hidden="true" size={18} /> : <Link2 aria-hidden="true" size={18} />}{copyLabel}
    </Button>
    <span role="status" className="sr-only">{copied === "done" ? "Link copied." : copied === "failed" ? "Could not copy the link." : ""}</span>
  </>;
}
