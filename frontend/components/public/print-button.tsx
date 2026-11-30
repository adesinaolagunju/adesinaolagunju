"use client";

export function PrintButton() {
  return <button type="button" className="ds-button ds-button-secondary" onClick={() => window.print()}>Print / save as PDF</button>;
}
