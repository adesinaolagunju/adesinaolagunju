"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
const canNativeShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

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
  // The native share sheet exists only where the browser has one; there are no third-party scripts.
  const shareable = useSyncExternalStore(noSubscribe, canNativeShare, () => false);
  return <div className="article-share">
    <button type="button" className="ds-button ds-button-secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(url); setStatus("Link copied."); }
      catch { setStatus("Copy the link from your address bar."); }
    }}>Copy link</button>
    {shareable && <button type="button" className="ds-button ds-button-secondary" onClick={async () => {
      try { await navigator.share({ url }); } catch { /* the reader cancelled the share sheet */ }
    }}>Share</button>}
    <span role="status" className="ds-muted text-sm">{status}</span></div>;
}
