"use client";

import { useEffect, useState } from "react";

export function ReadingProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const update = () => {
      const article = document.querySelector("#article-text");
      if (!article) return;
      const rect = article.getBoundingClientRect();
      setProgress(Math.max(0, Math.min(100, (window.innerHeight - rect.top) / (rect.height + window.innerHeight) * 100)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);
  return <div className="reading-progress" aria-hidden="true"><div style={{ width: `${progress}%` }} /></div>;
}

export function CopyLink({ url }: { url: string }) {
  const [status, setStatus] = useState("");
  return <div><button type="button" className="ds-button ds-button-secondary" onClick={async () => {
    try { await navigator.clipboard.writeText(url); setStatus("Link copied."); }
    catch { setStatus("Copy the link from your address bar."); }
  }}>Copy link</button><span role="status" className="ds-muted text-sm"> {status}</span></div>;
}
